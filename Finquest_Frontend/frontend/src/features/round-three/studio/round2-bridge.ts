/**
 * Round 2 → Round 3 client bridge helpers.
 * Maps Credit Council borrower keys to studio slugs and scales recovery values
 * from the team's actual finalized loan contracts.
 */

import { BORROWERS, type BorrowerRecord } from "./constants";
import {
  BORROWER_EPISODES,
  createPlaceholderEpisode,
  type Episode,
  type Ending,
} from "./data/borrowerEpisodes";

export const ROUND2_KEY_TO_SLUG: Record<string, string> = {
  elara: "elara-vance",
  rowan: "rowan-thorne",
  mira: "mira-selwyn",
  cassian: "cassian-vane",
  lyra: "lyra-pendelton",
  dorian: "dorian-blackwood",
};

export const SLUG_TO_ROUND2_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(ROUND2_KEY_TO_SLUG).map(([key, slug]) => [slug, key]),
);

export const UNLOCKED_BORROWERS_STORAGE_KEY = "r3_unlocked_borrowers";
export const ROUND2_CONTRACTS_STORAGE_KEY = "r3_round2_contracts";

export interface Round2HandoffBorrower {
  borrowerId: string;
  borrowerName: string;
  decision: "APPROVED" | "REJECTED" | string;
  allocatedAmount: string | number;
  annualInterestRate?: string | number | null;
  durationMonths?: number | null;
  monthlyInstalment?: string | number;
  totalInterest?: string | number;
  totalRepayment?: string | number | null;
  outstandingBalance?: string | number | null;
}

export interface Round2Handoff {
  schemaVersion?: string;
  teamId: string;
  totalAllocated: string | number;
  remainingTreasury: string | number;
  round2MaxAllocation?: string | number | null;
  unusedRound2Allocation?: string | number | null;
  borrowers: Round2HandoffBorrower[];
}

export interface BorrowerContract {
  slug: string;
  round2Key: string;
  allocatedAmount: number;
  outstandingBalance: number;
  annualInterestRate: number | null;
  durationMonths: number | null;
  monthlyInstalment: number | null;
  totalRepayment: number | null;
  totalInterest: number | null;
}

function asNumber(value: string | number | null | undefined): number {
  if (value == null || value === "") return 0;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function formatGalleons(amount: number): string {
  if (!Number.isFinite(amount)) return "0 G";
  const rounded = Math.abs(amount - Math.round(amount)) < 1e-9 ? Math.round(amount) : amount;
  return `${rounded.toLocaleString()} G`;
}

export function catalogOutstanding(slug: string): number {
  const record = BORROWERS.find((b) => b.slug === slug);
  if (!record) return 0;
  const digits = record.amount.replace(/[^0-9.]/g, "");
  const n = Number(digits);
  return Number.isFinite(n) ? n : 0;
}

/** Build contracts for borrowers with a positive Round 2 allocation. */
export function contractsFromHandoff(handoff: Round2Handoff | null | undefined): BorrowerContract[] {
  if (!handoff?.borrowers?.length) return [];
  const contracts: BorrowerContract[] = [];
  for (const borrower of handoff.borrowers) {
    const slug = ROUND2_KEY_TO_SLUG[borrower.borrowerId];
    if (!slug) continue;
    const decision = String(borrower.decision || "").trim().toUpperCase();
    if (decision && decision !== "APPROVED") continue;
    const allocated = asNumber(borrower.allocatedAmount);
    if (allocated <= 0) continue;
    const totalRepayment = asNumber(borrower.totalRepayment ?? borrower.outstandingBalance);
    const outstanding =
      asNumber(borrower.outstandingBalance) > 0
        ? asNumber(borrower.outstandingBalance)
        : totalRepayment > 0
          ? totalRepayment
          : allocated;
    contracts.push({
      slug,
      round2Key: borrower.borrowerId,
      allocatedAmount: allocated,
      outstandingBalance: outstanding,
      annualInterestRate:
        borrower.annualInterestRate == null ? null : asNumber(borrower.annualInterestRate),
      durationMonths: borrower.durationMonths ?? null,
      monthlyInstalment:
        borrower.monthlyInstalment == null ? null : asNumber(borrower.monthlyInstalment),
      totalRepayment: totalRepayment > 0 ? totalRepayment : allocated,
      totalInterest: borrower.totalInterest == null ? null : asNumber(borrower.totalInterest),
    });
  }
  return contracts;
}

/**
 * Day-15 balance: principal + principal x rate/100 x 15/365 (simple interest), the same
 * rule the Round 3 server uses. Used only when the server's own figure is unavailable.
 */
export function day15Balance(principal: number, annualRatePercent: number | null): number {
  const rate = annualRatePercent ?? 0;
  const value = principal + (principal * rate * 15) / (100 * 365);
  return Math.round(value * 10000) / 10000;
}

/**
 * Show the Day-15 balance the negotiation actually uses, never the full contractual
 * repayment. Server figures (from the episodes list) win; otherwise the same formula.
 */
export function withDay15Balances(
  contracts: BorrowerContract[],
  serverBalances: Record<string, number> | null,
): BorrowerContract[] {
  return contracts.map((contract) => {
    const fromServer = serverBalances?.[contract.slug];
    const outstanding =
      typeof fromServer === "number" && Number.isFinite(fromServer) && fromServer > 0
        ? fromServer
        : day15Balance(contract.allocatedAmount, contract.annualInterestRate);
    return { ...contract, outstandingBalance: outstanding };
  });
}

export function unlockedSlugsFromContracts(contracts: BorrowerContract[]): string[] {
  return contracts.map((c) => c.slug);
}

export function persistUnlockState(contracts: BorrowerContract[]): void {
  if (typeof window === "undefined") return;
  try {
    const slugs = unlockedSlugsFromContracts(contracts);
    window.localStorage.setItem(UNLOCKED_BORROWERS_STORAGE_KEY, JSON.stringify(slugs));
    window.localStorage.setItem(ROUND2_CONTRACTS_STORAGE_KEY, JSON.stringify(contracts));
  } catch {
    // ignore quota / private mode
  }
}

/** Drop cached unlock data when handoff fails or team context is stale. */
export function clearUnlockState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(UNLOCKED_BORROWERS_STORAGE_KEY);
    window.localStorage.removeItem(ROUND2_CONTRACTS_STORAGE_KEY);
  } catch {
    // ignore quota / private mode
  }
}

export function readUnlockedSlugs(): string[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(UNLOCKED_BORROWERS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((s): s is string => typeof s === "string");
  } catch {
    return null;
  }
}

export function readStoredContracts(): BorrowerContract[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ROUND2_CONTRACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BorrowerContract =>
        item &&
        typeof item === "object" &&
        typeof item.slug === "string" &&
        typeof item.outstandingBalance === "number",
    );
  } catch {
    return [];
  }
}

export function filterBorrowersByUnlock(
  unlocked: string[] | null | undefined,
  fallbackAllWhenUnknown = false,
): BorrowerRecord[] {
  if (!unlocked) {
    // Never invent a full six-borrower desk when handoff is missing.
    return fallbackAllWhenUnknown ? [...BORROWERS] : [];
  }
  const set = new Set(unlocked);
  return BORROWERS.filter((b) => set.has(b.slug)).map((b) => {
    const contract = readStoredContracts().find((c) => c.slug === b.slug);
    if (!contract) return b;
    return {
      ...b,
      amount: formatGalleons(contract.outstandingBalance),
      summaryText:
        b.summaryText === "Correspondence has not been opened."
          ? b.summaryText
          : b.summaryText,
      letter: b.letter.map((line) =>
        line.replace(b.amount, formatGalleons(contract.outstandingBalance)),
      ),
    };
  });
}

function roundRecovery(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value >= 1000) return Math.round(value / 1000) * 1000;
  if (value >= 10) return Math.round(value);
  return Math.round(value * 100) / 100;
}

function scaleEnding(ending: Ending, ratio: number): Ending {
  const immediate = roundRecovery(ending.immediateCash * ratio);
  const future = roundRecovery(ending.futureCommitted * ratio);
  return {
    ...ending,
    immediateCash: immediate,
    futureCommitted: future,
    contract: ending.contract
      .replace(/\d{1,3}(?:,\d{3})*/g, (match) => {
        // Best-effort: leave narrative text; cash figures come from numeric fields.
        return match;
      })
      .replace(
        /remits [\d,]+ G in immediate/,
        `remits ${immediate.toLocaleString()} G in immediate`,
      )
      .replace(
        /commits [\d,]+ G/,
        `commits ${future.toLocaleString()} G`,
      )
      .replace(
        /collects [\d,]+ G/,
        `collects ${immediate.toLocaleString()} G`,
      ),
  };
}

/** Scale a canned episode so recovery cash tracks the actual Round 2 outstanding. */
export function scaleEpisodeForContract(slug: string, outstanding: number): Episode {
  const catalog = catalogOutstanding(slug) || outstanding || 1;
  const ratio = outstanding > 0 ? outstanding / catalog : 1;
  const base = BORROWER_EPISODES[slug];

  if (!base || Math.abs(ratio - 1) < 1e-9) {
    if (base) return base;
    const record = BORROWERS.find((b) => b.slug === slug);
    return createPlaceholderEpisode(
      slug,
      record?.name ?? slug,
      record?.company ?? "Borrower",
      record?.tone ?? "Measured",
      outstanding || catalog,
    );
  }

  // For placeholder trees, rebuild from the actual outstanding so dialogue figures match.
  if (slug !== "elara-vance") {
    const record = BORROWERS.find((b) => b.slug === slug);
    return createPlaceholderEpisode(
      slug,
      record?.name ?? slug,
      record?.company ?? "Borrower",
      record?.tone ?? "Measured",
      outstanding,
    );
  }

  const endings: Record<string, Ending> = {};
  for (const [key, ending] of Object.entries(base.endings)) {
    endings[key] = scaleEnding(ending, ratio);
  }
  return { ...base, endings };
}

export function requiredBorrowerCount(unlocked: string[] | null | undefined): number {
  // null/undefined = handoff not loaded yet → require none until API/handoff arrives
  // (avoids locking the final vault behind a fake "6 of 6" when Round 2 funded fewer).
  if (unlocked == null) return 0;
  return unlocked.length;
}
