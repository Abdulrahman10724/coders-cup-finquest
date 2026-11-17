import { useEffect, useState } from 'react';

export const BORROWER_RESULTS_STORAGE_KEY = 'r3_borrower_results';
const BORROWER_RESULTS_CHANGE_EVENT = 'r3_borrower_results_changed';

export type BorrowerResultStatus = 'in_progress' | 'finished';
export type BorrowerResultType = 'good' | 'middle' | 'bad';

export interface BorrowerResultEntry {
  status: BorrowerResultStatus;
  type?: BorrowerResultType;
  immediateCash?: number;
  futureCommitted?: number;
}

export type BorrowerResultsMap = Record<string, BorrowerResultEntry>;

function isValidResultEntry(val: unknown): val is BorrowerResultEntry {
  if (!val || typeof val !== 'object') return false;
  const record = val as Record<string, unknown>;
  if (record.status !== 'in_progress' && record.status !== 'finished') {
    return false;
  }
  if (
    record.type !== undefined &&
    record.type !== 'good' &&
    record.type !== 'middle' &&
    record.type !== 'bad'
  ) {
    return false;
  }
  if (record.immediateCash !== undefined && typeof record.immediateCash !== 'number') {
    return false;
  }
  if (record.futureCommitted !== undefined && typeof record.futureCommitted !== 'number') {
    return false;
  }
  return true;
}

/**
 * Safely reads "r3_borrower_results" from localStorage.
 * Handles missing or malformed JSON without crashing (returns {}).
 */
export function readBorrowerResults(): BorrowerResultsMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BORROWER_RESULTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const sanitized: BorrowerResultsMap = {};
    for (const [slug, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (isValidResultEntry(value)) {
        sanitized[slug] = value;
      }
    }
    return sanitized;
  } catch {
    return {};
  }
}

/**
 * Writes the full results map to localStorage and notifies subscribers.
 * Exported so the episode screen or ?demo=1 helper can write results.
 */
export function writeBorrowerResultsMap(nextMap: BorrowerResultsMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BORROWER_RESULTS_STORAGE_KEY, JSON.stringify(nextMap));
    window.dispatchEvent(new CustomEvent(BORROWER_RESULTS_CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

/**
 * Updates a single borrower's result entry in localStorage.
 */
export function writeBorrowerResult(slug: string, entry: BorrowerResultEntry): void {
  const current = readBorrowerResults();
  writeBorrowerResultsMap({
    ...current,
    [slug]: entry,
  });
}

/** UI-only seal stamps from the authoritative negotiation inbox (not a second engine). */
export function syncBorrowerResultsFromInbox(
  cards: Array<{
    borrower_id: string;
    status: string;
    closed: boolean;
  }>,
): void {
  const next: BorrowerResultsMap = { ...readBorrowerResults() };
  let changed = false;
  for (const card of cards) {
    const previous = next[card.borrower_id];
    if (card.closed || card.status === "accepted" || card.status === "rejected") {
      const type: BorrowerResultType = card.status === "rejected" ? "bad" : "good";
      if (
        !previous ||
        previous.status !== "finished" ||
        previous.type !== type
      ) {
        next[card.borrower_id] = { status: "finished", type };
        changed = true;
      }
    } else if (card.status !== "unopened") {
      if (!previous || previous.status === "finished") {
        next[card.borrower_id] = { status: "in_progress" };
        changed = true;
      }
    }
  }
  if (changed) writeBorrowerResultsMap(next);
}

/**
 * Mirror the episode engine (the authoritative Round 3 negotiation) onto the
 * dashboard/desk stamps: SETTLED episodes are finished with their recovered cash.
 */
export function syncBorrowerResultsFromEpisodes(
  cards: Array<{ borrower_id: string; state: string; recovered_amount: string | null }>,
): void {
  const next: BorrowerResultsMap = { ...readBorrowerResults() };
  let changed = false;
  for (const card of cards) {
    const previous = next[card.borrower_id];
    if (card.state === 'SETTLED') {
      const cash = Number(card.recovered_amount ?? 0);
      const immediateCash = Number.isFinite(cash) ? cash : 0;
      if (!previous || previous.status !== 'finished' || previous.immediateCash !== immediateCash) {
        next[card.borrower_id] = { status: 'finished', immediateCash, futureCommitted: 0 };
        changed = true;
      }
    } else if (card.state !== 'NOT_STARTED') {
      if (!previous || previous.status !== 'in_progress') {
        next[card.borrower_id] = { status: 'in_progress' };
        changed = true;
      }
    } else if (previous) {
      delete next[card.borrower_id];
      changed = true;
    }
  }
  if (changed) writeBorrowerResultsMap(next);
}

/**
 * Clears all saved borrower results and episode progress from localStorage.
 */
export function clearBorrowerResults(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(BORROWER_RESULTS_STORAGE_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('r3_episode_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    window.dispatchEvent(new CustomEvent(BORROWER_RESULTS_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Subscribes to changes on "r3_borrower_results" (both cross-tab storage events
 * and same-tab updates).
 */
export function subscribeBorrowerResults(onChange: (results: BorrowerResultsMap) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleUpdate = () => {
    onChange(readBorrowerResults());
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === BORROWER_RESULTS_STORAGE_KEY) {
      handleUpdate();
    }
  };

  window.addEventListener('storage', handleStorage);
  window.addEventListener(BORROWER_RESULTS_CHANGE_EVENT, handleUpdate);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener(BORROWER_RESULTS_CHANGE_EVENT, handleUpdate);
  };
}

/**
 * React hook for reading and subscribing to "r3_borrower_results".
 */
export function useBorrowerResults(): BorrowerResultsMap {
  const [results, setResults] = useState<BorrowerResultsMap>(() => readBorrowerResults());

  useEffect(() => {
    setResults(readBorrowerResults());
    return subscribeBorrowerResults((updated) => {
      setResults(updated);
    });
  }, []);

  return results;
}
