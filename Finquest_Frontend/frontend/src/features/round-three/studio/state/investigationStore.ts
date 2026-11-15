import { useCallback, useEffect, useState } from 'react';
import { assetLiquidationApi } from '@/lib/api/client';
import { AUCTION_LOTS } from '../data/auctionLots';

export const INVESTIGATION_STATE_STORAGE_KEY = 'r3_investigation_state';
const INVESTIGATION_STATE_CHANGE_EVENT = 'r3_investigation_state_changed';

/** Max confidential hints a team may unlock (backend investigation_limit). */
export const MAX_INVESTIGATION_CREDITS = 5;
export const MAX_NOTE_LENGTH = 140;

const VALID_LOT_SLUGS = new Set(AUCTION_LOTS.map((l) => l.slug));

export interface PersistedInvestigationState {
  creditsRemaining: number;
  /** Asset slugs whose confidential hint is unlocked for this team (persists). */
  unlockedHints: string[];
  notes: Record<string, string>;
}

function emptyState(): PersistedInvestigationState {
  return {
    creditsRemaining: MAX_INVESTIGATION_CREDITS,
    unlockedHints: [],
    notes: {},
  };
}

function normalize(unlockedHints: string[], notes: Record<string, string> = {}): PersistedInvestigationState {
  const unique = [...new Set(unlockedHints.filter((slug) => VALID_LOT_SLUGS.has(slug)))].slice(
    0,
    MAX_INVESTIGATION_CREDITS
  );
  return {
    unlockedHints: unique,
    creditsRemaining: Math.max(0, MAX_INVESTIGATION_CREDITS - unique.length),
    notes,
  };
}

export function readInvestigationState(): PersistedInvestigationState {
  if (typeof window === 'undefined') return emptyState();
  try {
    const raw = window.localStorage.getItem(INVESTIGATION_STATE_STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return emptyState();
    const rec = parsed as Record<string, unknown>;

    const unlocked: string[] = [];
    if (Array.isArray(rec.unlockedHints)) {
      for (const slug of rec.unlockedHints) {
        if (typeof slug === 'string') unlocked.push(slug);
      }
    } else if (rec.unsealed && typeof rec.unsealed === 'object' && !Array.isArray(rec.unsealed)) {
      unlocked.push(...Object.keys(rec.unsealed as Record<string, unknown>));
    }

    const notes: Record<string, string> = {};
    if (rec.notes && typeof rec.notes === 'object' && !Array.isArray(rec.notes)) {
      for (const [slug, text] of Object.entries(rec.notes as Record<string, unknown>)) {
        if (VALID_LOT_SLUGS.has(slug) && typeof text === 'string') {
          notes[slug] = text.slice(0, MAX_NOTE_LENGTH);
        }
      }
    }

    return normalize(unlocked, notes);
  } catch {
    return emptyState();
  }
}

export function writeInvestigationState(next: PersistedInvestigationState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(INVESTIGATION_STATE_STORAGE_KEY, JSON.stringify(normalize(next.unlockedHints, next.notes)));
    window.dispatchEvent(new CustomEvent(INVESTIGATION_STATE_CHANGE_EVENT));
  } catch {
    // ignore
  }
}

/** Pull authoritative unlocked hints from backend marketplace (team-scoped, permanent). */
export async function hydrateHintsFromBackend(): Promise<PersistedInvestigationState> {
  const current = readInvestigationState();
  try {
    const market = await assetLiquidationApi.marketplace();
    const unlocked = market.assets
      .filter((card) => card.investigation_status === 'investigated')
      .map((card) => card.asset_id)
      .filter((id) => VALID_LOT_SLUGS.has(id));
    const merged = normalize([...current.unlockedHints, ...unlocked], current.notes);
    // Prefer backend remaining count when available.
    if (typeof market.investigation_credits_remaining === 'number') {
      merged.creditsRemaining = Math.max(0, market.investigation_credits_remaining);
      // Keep unlocked list consistent with credits if backend is source of truth.
      if (unlocked.length > 0) {
        merged.unlockedHints = unlocked.slice(0, MAX_INVESTIGATION_CREDITS);
        merged.creditsRemaining = Math.max(0, MAX_INVESTIGATION_CREDITS - merged.unlockedHints.length);
      }
    }
    writeInvestigationState(merged);
    return merged;
  } catch {
    return current;
  }
}

/**
 * Unlock confidential hint for one asset.
 * Backend is authoritative: persists on team, free re-open forever, max 5.
 */
export async function unlockAssetHint(lotSlug: string): Promise<{ ok: boolean; message?: string }> {
  if (!VALID_LOT_SLUGS.has(lotSlug)) {
    return { ok: false, message: 'Unknown asset.' };
  }
  const current = readInvestigationState();
  if (current.unlockedHints.includes(lotSlug)) {
    return { ok: true }; // already unlocked — stays unlocked
  }
  if (current.creditsRemaining <= 0) {
    return { ok: false, message: 'No confidential hints remaining (maximum 5).' };
  }

  try {
    const result = await assetLiquidationApi.investigate(lotSlug);
    const unlockedHints = current.unlockedHints.includes(lotSlug)
      ? current.unlockedHints
      : [...current.unlockedHints, lotSlug];
    writeInvestigationState(
      normalize(unlockedHints, current.notes)
    );
    // Prefer server remaining credits when returned.
    if (typeof result.investigation_credits_remaining === 'number') {
      const next = readInvestigationState();
      writeInvestigationState({
        ...next,
        creditsRemaining: Math.max(0, result.investigation_credits_remaining),
      });
    }
    return { ok: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Hint unlock failed on the server.';
    return { ok: false, message };
  }
}

export function saveInvestigationNote(lotSlug: string, rawNote: string): void {
  const current = readInvestigationState();
  const lines = rawNote.split(/\r?\n/).slice(0, 3);
  writeInvestigationState({
    ...current,
    notes: {
      ...current.notes,
      [lotSlug]: lines.join('\n').slice(0, MAX_NOTE_LENGTH),
    },
  });
}

export function useInvestigationState() {
  const [state, setState] = useState<PersistedInvestigationState>(() => readInvestigationState());

  useEffect(() => {
    const sync = () => setState(readInvestigationState());
    sync();
    void hydrateHintsFromBackend().then(setState);

    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === INVESTIGATION_STATE_STORAGE_KEY) sync();
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(INVESTIGATION_STATE_CHANGE_EVENT, sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(INVESTIGATION_STATE_CHANGE_EVENT, sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  const unlockHint = useCallback(async (lotSlug: string) => {
    const result = await unlockAssetHint(lotSlug);
    setState(readInvestigationState());
    return result;
  }, []);

  const updateNote = useCallback((lotSlug: string, note: string) => {
    saveInvestigationNote(lotSlug, note);
    setState(readInvestigationState());
  }, []);

  return {
    creditsRemaining: state.creditsRemaining,
    unlockedHints: state.unlockedHints,
    notesMap: state.notes,
    unlockHint,
    updateNote,
  };
}
