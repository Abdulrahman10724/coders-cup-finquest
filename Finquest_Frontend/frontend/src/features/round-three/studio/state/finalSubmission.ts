import { useEffect, useState } from 'react';
import { assetLiquidationApi } from '@/lib/api/client';
import {
  BORROWERS,
  MAX_ASSET_SALES,
  REQUIRED_ASSET_SALES,
  REQUIRED_BORROWERS,
} from '../constants';
import { readBorrowerResults } from './borrowerResults';
import { hydrateAuctionFromBackend, readAuctionState } from './auctionStore';
import { readUnlockedSlugs } from '../round2-bridge';

export { REQUIRED_BORROWERS, REQUIRED_ASSET_SALES };

// v2: earlier builds wrote a submission record as soon as assets were sold (the
// asset desk was completed at sale time), which skipped the vault lock and the
// ledger ceremony. Those cached records are ignored; real submissions are restored
// from the backend below.
export const FINAL_SUBMISSION_STORAGE_KEY = 'r3_final_submission_v2';
export const VAULT3_UNLOCK_SEEN_KEY = 'r3_vault3_unlock_seen_v2';
const FINAL_SUBMISSION_CHANGE_EVENT = 'r3_final_submission_changed';

export interface FinalSubmissionRecord {
  submittedAt: string;
  borrowerCash: number;
  futureInstalments: number;
  assetProceeds: number;
  soldSlugs: string[];
  total: number;
}

/**
 * Final vault unlock:
 * - finished count among unlocked (Round-2-funded) borrowers equals the required count, AND
 * - auction sold with between REQUIRED_ASSET_SALES and MAX_ASSET_SALES lots.
 * When Round 2 funded zero borrowers, the recovery track requirement is 0.
 */
export function isFinalUnlocked(
  requiredBorrowers?: number,
  unlockedSlugs?: string[],
  options?: { borrowerTrackComplete?: boolean },
): boolean {
  if (typeof window === 'undefined') return false;
  try {
    // Never invent six unlocked borrowers when handoff/cache is missing.
    const storedUnlock = unlockedSlugs ?? readUnlockedSlugs() ?? [];
    const required =
      typeof requiredBorrowers === 'number'
        ? requiredBorrowers
        : storedUnlock.length;

    // Prefer authoritative API desk completion when the host provides it.
    if (typeof options?.borrowerTrackComplete === 'boolean') {
      if (!options.borrowerTrackComplete) return false;
    } else {
      const borrowerMap = readBorrowerResults();
      const validBorrowerSlugs = new Set(storedUnlock);
      let finishedCount = 0;
      for (const [slug, entry] of Object.entries(borrowerMap)) {
        if (validBorrowerSlugs.has(slug) && entry && entry.status === 'finished') {
          finishedCount += 1;
        }
      }
      if (finishedCount !== required) {
        return false;
      }
    }

    const auction = readAuctionState();
    const soldCount = Array.isArray(auction.soldSlugs) ? auction.soldSlugs.length : 0;
    if (
      auction.status !== 'sold' ||
      soldCount < REQUIRED_ASSET_SALES ||
      soldCount > MAX_ASSET_SALES
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Checks whether the one-time Vault 03 chain-break animation has already played.
 */
export function hasSeenVault3Unlock(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(VAULT3_UNLOCK_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Marks the one-time Vault 03 chain-break animation as seen.
 */
export function markVault3UnlockSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VAULT3_UNLOCK_SEEN_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Safely reads "r3_final_submission" from localStorage.
 * Returns null if missing or malformed.
 */
export function readFinalSubmission(): FinalSubmissionRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FINAL_SUBMISSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    const rec = parsed as Record<string, unknown>;
    if (
      typeof rec.submittedAt !== 'string' ||
      typeof rec.borrowerCash !== 'number' ||
      !Number.isFinite(rec.borrowerCash) ||
      typeof rec.futureInstalments !== 'number' ||
      !Number.isFinite(rec.futureInstalments) ||
      typeof rec.assetProceeds !== 'number' ||
      !Number.isFinite(rec.assetProceeds) ||
      typeof rec.total !== 'number' ||
      !Number.isFinite(rec.total) ||
      !Array.isArray(rec.soldSlugs)
    ) {
      return null;
    }

    const soldSlugs = rec.soldSlugs.filter(
      (s): s is string => typeof s === 'string'
    );

    return {
      submittedAt: rec.submittedAt,
      borrowerCash: rec.borrowerCash,
      futureInstalments: rec.futureInstalments,
      assetProceeds: rec.assetProceeds,
      soldSlugs,
      total: rec.total,
    };
  } catch {
    return null;
  }
}

/**
 * Cache a final submission locally for UX. Prefer submitFinalOnBackend().
 * Does NOT overwrite if a valid submission already exists.
 */
export function writeFinalSubmission(
  record: FinalSubmissionRecord
): FinalSubmissionRecord {
  const existing = readFinalSubmission();
  if (existing) {
    return existing;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        FINAL_SUBMISSION_STORAGE_KEY,
        JSON.stringify(record)
      );
      window.dispatchEvent(new CustomEvent(FINAL_SUBMISSION_CHANGE_EVENT));
    } catch {
      // Ignore quota errors
    }
  }
  return record;
}

/**
 * Restore final submission from backend evaluation when already complete.
 */
export async function hydrateFinalSubmissionFromBackend(
  fallback?: Partial<FinalSubmissionRecord>
): Promise<FinalSubmissionRecord | null> {
  const existing = readFinalSubmission();
  try {
    const [evaluation, auction] = await Promise.all([
      assetLiquidationApi.evaluation().catch(() => null),
      hydrateAuctionFromBackend(),
    ]);
    if (!evaluation?.completed) {
      return existing;
    }
    // Restore only a genuine submission: the vault must have been unlockable
    // (every funded borrower settled + the required assets sold).
    if (!existing && !isFinalUnlocked()) {
      return null;
    }
    const evalCash = Number(evaluation.total_net_cash_raised ?? NaN);
    const assetProceeds =
      existing?.assetProceeds ??
      fallback?.assetProceeds ??
      (auction.cashRaised > 0
        ? auction.cashRaised
        : Number.isFinite(evalCash)
          ? evalCash
          : 0);
    const borrowerCash = existing?.borrowerCash ?? fallback?.borrowerCash ?? 0;
    const record: FinalSubmissionRecord = {
      submittedAt: existing?.submittedAt ?? new Date().toISOString(),
      borrowerCash,
      futureInstalments: existing?.futureInstalments ?? fallback?.futureInstalments ?? 0,
      assetProceeds,
      soldSlugs:
        existing?.soldSlugs?.length
          ? existing.soldSlugs
          : auction.soldSlugs.length
            ? auction.soldSlugs
            : (fallback?.soldSlugs ?? []),
      total: existing?.total ?? fallback?.total ?? borrowerCash + assetProceeds,
    };
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(FINAL_SUBMISSION_STORAGE_KEY, JSON.stringify(record));
      window.dispatchEvent(new CustomEvent(FINAL_SUBMISSION_CHANGE_EVENT));
    }
    return record;
  } catch {
    return existing;
  }
}

/**
 * Persist Round 3 asset completion + evaluation on the backend, then cache locally.
 */
export async function submitFinalOnBackend(
  record: FinalSubmissionRecord
): Promise<{ ok: boolean; record: FinalSubmissionRecord; message?: string }> {
  const existing = readFinalSubmission();
  if (existing) {
    return { ok: true, record: existing };
  }
  try {
    await assetLiquidationApi.complete();
    const saved = writeFinalSubmission(record);
    return { ok: true, record: saved };
  } catch (error) {
    // Sales may already be complete; still cache the treasury statement for the UI.
    try {
      const evaluation = await assetLiquidationApi.evaluation();
      if (evaluation?.completed) {
        const saved = writeFinalSubmission(record);
        return { ok: true, record: saved };
      }
    } catch {
      // fall through
    }
    return {
      ok: false,
      record,
      message: error instanceof Error ? error.message : 'Could not submit Round 3 evaluation.',
    };
  }
}

/**
 * Subscribes to changes on "r3_final_submission" (cross-tab storage events,
 * same-tab custom events, and window focus).
 */
export function subscribeFinalSubmission(
  onChange: (submission: FinalSubmissionRecord | null) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const notify = () => {
    onChange(readFinalSubmission());
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === FINAL_SUBMISSION_STORAGE_KEY) {
      notify();
    }
  };

  window.addEventListener('storage', handleStorage);
  window.addEventListener(FINAL_SUBMISSION_CHANGE_EVENT, notify);
  window.addEventListener('focus', notify);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(FINAL_SUBMISSION_CHANGE_EVENT, notify);
    window.removeEventListener('focus', notify);
  };
}

/**
 * React hook for subscribing to the persisted final submission state.
 */
export function useFinalSubmission(): FinalSubmissionRecord | null {
  const [submission, setSubmission] = useState<FinalSubmissionRecord | null>(
    () => readFinalSubmission()
  );

  useEffect(() => {
    setSubmission(readFinalSubmission());
    return subscribeFinalSubmission((next) => {
      setSubmission(next);
    });
  }, []);

  return submission;
}
