import { assetLiquidationApi } from '@/lib/api/client';
import { AUCTION_LOTS } from '../data/auctionLots';
import { REQUIRED_ASSET_SALES } from '../constants';

export const AUCTION_STATE_STORAGE_KEY = 'r3_auction_state';
export const ASSET_RESULTS_STORAGE_KEY = 'r3_asset_results';
const AUCTION_STATE_CHANGE_EVENT = 'r3_auction_state_changed';

export const MAX_AUCTION_SLOTS = 3;
export const MAX_APPRAISAL_HINTS = 3;

export type AuctionStatus = 'selecting' | 'sold';

export interface PersistedAuctionState {
  status: AuctionStatus;
  selectedSlugs: string[];
  soldSlugs: string[];
  cashRaised: number;
  appraisedSlugs: string[];
  /** True when last hydrate came from backend marketplace. */
  serverSynced?: boolean;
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
  serverSynced: false,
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

function cashFromSlugs(slugs: string[]): number {
  // Display fallback only — never treat as authoritative after a server hydrate.
  return slugs.reduce((sum, slug) => {
    const lot = AUCTION_LOTS.find((l) => l.slug === slug);
    return sum + (lot ? lot.offer : 0);
  }, 0);
}

function moneyNumber(value: string | number | null | undefined): number {
  if (value == null || value === "") return 0;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Cache-only read for instant UI paint. Prefer hydrateAuctionFromBackend().
 */
export function readAuctionState(): PersistedAuctionState {
  if (typeof window === 'undefined') return { ...DEFAULT_AUCTION_STATE };
  try {
    const raw = window.localStorage.getItem(AUCTION_STATE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUCTION_STATE };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_AUCTION_STATE };
    }
    const rec = parsed as Record<string, unknown>;
    const soldSlugs = sanitizeSlugArray(rec.soldSlugs ?? [], MAX_AUCTION_SLOTS);
    const selectedSlugs = sanitizeSlugArray(
      rec.selectedSlugs ?? soldSlugs,
      MAX_AUCTION_SLOTS
    );
    const status: AuctionStatus =
      rec.status === 'sold' && soldSlugs.length >= 1 ? 'sold' : 'selecting';
    return {
      status,
      selectedSlugs: status === 'sold' ? soldSlugs : selectedSlugs,
      soldSlugs: status === 'sold' ? soldSlugs : [],
      cashRaised:
        typeof rec.cashRaised === 'number' && Number.isFinite(rec.cashRaised)
          ? rec.cashRaised
          : cashFromSlugs(soldSlugs),
      appraisedSlugs: sanitizeSlugArray(rec.appraisedSlugs, MAX_APPRAISAL_HINTS),
      serverSynced: rec.serverSynced === true,
    };
  } catch {
    return { ...DEFAULT_AUCTION_STATE };
  }
}

export function writeAuctionState(next: PersistedAuctionState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUCTION_STATE_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(AUCTION_STATE_CHANGE_EVENT));
  } catch {
    // ignore
  }
}

export function writeAssetResults(results: PersistedAssetResults): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ASSET_RESULTS_STORAGE_KEY, JSON.stringify(results));
    window.dispatchEvent(new CustomEvent(AUCTION_STATE_CHANGE_EVENT));
  } catch {
    // ignore
  }
}

/**
 * Authoritative hydrate from Supabase-backed Round 3 APIs.
 * Sold assets + proceeds come from the team's persisted marketplace/liquidity.
 */
export async function hydrateAuctionFromBackend(): Promise<PersistedAuctionState> {
  try {
    const [market, liquidity, evaluation] = await Promise.all([
      assetLiquidationApi.marketplace(),
      assetLiquidationApi.liquidity().catch(() => null),
      assetLiquidationApi.evaluation().catch(() => null),
    ]);
    const soldSlugs = market.assets
      .filter((card) => card.sale_status === 'sold')
      .map((card) => card.asset_id)
      .filter((id) => VALID_LOT_SLUGS.has(id))
      .slice(0, MAX_AUCTION_SLOTS);

    const completed = Boolean(liquidity?.completed) || Boolean(evaluation?.completed);
    // Prefer evaluation totals (actual credited sale proceeds), never static lot offers.
    const cashRaised =
      evaluation != null
        ? moneyNumber(evaluation.total_net_cash_raised)
        : soldSlugs.reduce((sum, slug) => {
            const card = market.assets.find((item) => item.asset_id === slug);
            return sum + moneyNumber(card?.net_selling_price);
          }, 0);

    const next: PersistedAuctionState = {
      status: completed && soldSlugs.length >= 1 ? 'sold' : 'selecting',
      selectedSlugs: soldSlugs.length > 0 ? soldSlugs : readAuctionState().selectedSlugs,
      soldSlugs: completed && soldSlugs.length >= 1 ? soldSlugs : soldSlugs,
      cashRaised,
      appraisedSlugs: market.assets
        .filter((card) => card.investigation_status === 'investigated')
        .map((card) => card.asset_id)
        .filter((id) => VALID_LOT_SLUGS.has(id))
        .slice(0, MAX_APPRAISAL_HINTS),
      serverSynced: true,
    };
    // When sales exist but complete() has not sealed the desk, keep status selecting
    // so the team can still adjust until the backend marks the track complete.
    if (!completed && soldSlugs.length >= 1) {
      next.status = 'sold';
      next.selectedSlugs = soldSlugs;
      next.soldSlugs = soldSlugs;
    }
    writeAuctionState(next);
    if (next.soldSlugs.length >= 1) {
      writeAssetResults({
        sold: next.soldSlugs.length,
        cashRaised: next.cashRaised,
        soldSlugs: next.soldSlugs,
      });
    }
    return next;
  } catch {
    return readAuctionState();
  }
}

/**
 * Confirm sales on the backend (1–3 assets). Local cache updates only after success.
 */
export async function confirmSalesOnBackend(
  slugs: string[]
): Promise<{ ok: boolean; state: PersistedAuctionState; message?: string }> {
  const unique = sanitizeSlugArray(slugs, MAX_AUCTION_SLOTS);
  if (unique.length < REQUIRED_ASSET_SALES || unique.length > MAX_AUCTION_SLOTS) {
    return {
      ok: false,
      state: readAuctionState(),
      message: `Select ${REQUIRED_ASSET_SALES === MAX_AUCTION_SLOTS ? MAX_AUCTION_SLOTS : `between ${REQUIRED_ASSET_SALES} and ${MAX_AUCTION_SLOTS}`} assets to sell.`,
    };
  }

  try {
    // Sell any not already sold on the server (idempotent per asset via idempotency_key).
    const market = await assetLiquidationApi.marketplace();
    const alreadySold = new Set(
      market.assets.filter((a) => a.sale_status === 'sold').map((a) => a.asset_id)
    );

    for (const slug of unique) {
      if (alreadySold.has(slug)) continue;
      const key =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${slug}-${Date.now()}`;
      await assetLiquidationApi.sell(slug, key);
    }

    // Selling does NOT complete the asset track. complete() is called only by the
    // Final Treasury Submission, so a backend "completed" flag always means the
    // team really submitted (and the vault lock + ledger ceremony stay intact).
    const state = await hydrateAuctionFromBackend();
    return { ok: true, state };
  } catch (error) {
    return {
      ok: false,
      state: readAuctionState(),
      message: error instanceof Error ? error.message : 'Sale could not be persisted.',
    };
  }
}

export function resetAuctionState(): PersistedAuctionState {
  const fresh: PersistedAuctionState = { ...DEFAULT_AUCTION_STATE };
  writeAuctionState(fresh);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ASSET_RESULTS_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return fresh;
}

export function useAuctionStateChange(listener: () => void): void {
  if (typeof window === 'undefined') return;
  window.addEventListener(AUCTION_STATE_CHANGE_EVENT, listener);
}
