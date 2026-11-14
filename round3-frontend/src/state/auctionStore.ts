import { AUCTION_LOTS } from '../data/auctionLots';

export const AUCTION_STATE_STORAGE_KEY = 'r3_auction_state';
export const ASSET_RESULTS_STORAGE_KEY = 'r3_asset_results';
const AUCTION_STATE_CHANGE_EVENT = 'r3_auction_state_changed';

export const MAX_AUCTION_SLOTS = 5;
export const MAX_APPRAISAL_HINTS = 3;

export type AuctionStatus = 'selecting' | 'sold';

export interface PersistedAuctionState {
  status: AuctionStatus;
  selectedSlugs: string[];
  soldSlugs: string[];
  cashRaised: number;
  appraisedSlugs: string[];
}

export interface PersistedAssetResults {
  sold: number;
  cashRaised: number;
  soldSlugs: string[];
}

const VALID_LOT_SLUGS = new Set(AUCTION_LOTS.map((lot) => lot.slug));

const DEFAULT_AUCTION_STATE: PersistedAuctionState = {
  status: 'selecting',
  selectedSlugs: [],
  soldSlugs: [],
  cashRaised: 0,
  appraisedSlugs: [],
};

function sanitizeSlugArray(input: unknown, maxLen: number): string[] {
  if (!Array.isArray(input)) return [];
  const result: string[] = [];
  for (const item of input) {
    if (
      typeof item === 'string' &&
      VALID_LOT_SLUGS.has(item) &&
      !result.includes(item) &&
      result.length < maxLen
    ) {
      result.push(item);
    }
  }
  return result;
}

const AUCTION_REFRESH_VERSION_KEY = 'r3_auction_refresh_v2';

function ensureFreshAuctionSession(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(AUCTION_REFRESH_VERSION_KEY) !== '1') {
      window.localStorage.removeItem(AUCTION_STATE_STORAGE_KEY);
      window.localStorage.removeItem(ASSET_RESULTS_STORAGE_KEY);
      window.localStorage.setItem(AUCTION_REFRESH_VERSION_KEY, '1');
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Safely reads "r3_auction_state" from localStorage.
 * Handles missing or malformed JSON without crashing.
 */
export function readAuctionState(): PersistedAuctionState {
  if (typeof window === 'undefined') return { ...DEFAULT_AUCTION_STATE };
  ensureFreshAuctionSession();
  try {
    const raw = window.localStorage.getItem(AUCTION_STATE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUCTION_STATE };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_AUCTION_STATE };
    }
    const rec = parsed as Record<string, unknown>;
    const rawStatus: AuctionStatus = rec.status === 'sold' ? 'sold' : 'selecting';
    const appraisedSlugs = sanitizeSlugArray(rec.appraisedSlugs, MAX_APPRAISAL_HINTS);

    if (rawStatus === 'sold') {
      const soldSlugs = sanitizeSlugArray(rec.soldSlugs ?? rec.selectedSlugs, MAX_AUCTION_SLOTS);
      // Only keep 'sold' lock if all 5 required lots were actually sold
      if (soldSlugs.length === MAX_AUCTION_SLOTS) {
        const computedCash = soldSlugs.reduce((sum, slug) => {
          const lot = AUCTION_LOTS.find((l) => l.slug === slug);
          return sum + (lot ? lot.offer : 0);
        }, 0);
        const cashRaised =
          typeof rec.cashRaised === 'number' && Number.isFinite(rec.cashRaised) && rec.cashRaised >= 0
            ? rec.cashRaised
            : computedCash;

        return {
          status: 'sold',
          selectedSlugs: soldSlugs,
          soldSlugs,
          cashRaised,
          appraisedSlugs,
        };
      }

      // Otherwise unlock back to 'selecting' so the remaining lots are not stuck locked
      return {
        status: 'selecting',
        selectedSlugs: soldSlugs,
        soldSlugs: [],
        cashRaised: 0,
        appraisedSlugs,
      };
    }

    const selectedSlugs = sanitizeSlugArray(rec.selectedSlugs, MAX_AUCTION_SLOTS);
    return {
      status: 'selecting',
      selectedSlugs,
      soldSlugs: [],
      cashRaised: 0,
      appraisedSlugs,
    };
  } catch {
    return { ...DEFAULT_AUCTION_STATE };
  }
}

/**
 * Writes "r3_auction_state" to localStorage.
 */
export function writeAuctionState(next: PersistedAuctionState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUCTION_STATE_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(AUCTION_STATE_CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

/**
 * Writes "r3_asset_results" to localStorage when the sale is confirmed
 * so the dashboard can read { sold, cashRaised, soldSlugs } later.
 */
export function writeAssetResults(results: PersistedAssetResults): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ASSET_RESULTS_STORAGE_KEY, JSON.stringify(results));
    window.dispatchEvent(new CustomEvent(AUCTION_STATE_CHANGE_EVENT));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Resets the auction back to a clean 'selecting' state with all 10 lots unlocked.
 */
export function resetAuctionState(): PersistedAuctionState {
  const fresh: PersistedAuctionState = {
    status: 'selecting',
    selectedSlugs: [],
    soldSlugs: [],
    cashRaised: 0,
    appraisedSlugs: [],
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(AUCTION_STATE_STORAGE_KEY, JSON.stringify(fresh));
      window.localStorage.removeItem(ASSET_RESULTS_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent(AUCTION_STATE_CHANGE_EVENT));
    } catch {
      // Ignore storage errors
    }
  }
  return fresh;
}
