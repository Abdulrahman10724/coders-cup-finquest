import type { RoundTwoBorrower, RoundTwoScenario } from "@/types/api";
import { formatAmount, formatUnits, minUnits, toUnits, ZERO } from "./money";

export type LedgerProblem =
  | { kind: "borrower"; borrowerKey: string; message: string }
  | { kind: "total"; message: string }
  | { kind: "conflict"; message: string }
  | { kind: "general"; message: string };

const CONFLICT = /updated elsewhere|changed before finalization|changed elsewhere/i;

export function ceilingFor(borrower: RoundTwoBorrower, scenario: RoundTwoScenario) {
  return formatUnits(minUnits(toUnits(borrower.requested_amount), toUnits(borrower.maximum_loan), toUnits(scenario.maximum_loan)));
}

export function floorFor(borrower: RoundTwoBorrower, scenario: RoundTwoScenario) {
  const a = toUnits(borrower.minimum_loan) ?? ZERO, b = toUnits(scenario.minimum_loan) ?? ZERO;
  return formatUnits(a > b ? a : b);
}

/** Translate a backend 409/422 message into a problem attached to the right place on screen. */
export function describeProblem(status: number | undefined, message: string, scenario: RoundTwoScenario): LedgerProblem {
  const unit = scenario.currency_unit;
  if (status === 409 && CONFLICT.test(message)) {
    return { kind: "conflict", message: "Another team member saved first. Reload the ledger." };
  }
  const borrowerKey = /(?:allocation for|not allowed for) ([\w-]+)/i.exec(message)?.[1];
  const borrower = scenario.borrowers.find((item) => item.key === borrowerKey);
  if (borrower) {
    if (/exceeds/i.test(message)) return { kind: "borrower", borrowerKey: borrower.key, message: `Over the request or maximum. The most this station can receive is ${ceilingFor(borrower, scenario)} ${unit}.` };
    if (/below/i.test(message)) return { kind: "borrower", borrowerKey: borrower.key, message: `Under the minimum. Enter 0 or at least ${floorFor(borrower, scenario)} ${unit}.` };
    if (/integer/i.test(message)) return { kind: "borrower", borrowerKey: borrower.key, message: "Whole numbers only for this scenario." };
    if (/partial/i.test(message)) return { kind: "borrower", borrowerKey: borrower.key, message: `All-or-nothing: enter 0 or the full ${formatAmount(borrower.requested_amount)} ${unit} requested.` };
    return { kind: "borrower", borrowerKey: borrower.key, message };
  }
  if (/after required reserve/i.test(message)) {
    const lendable = (toUnits(scenario.treasury_amount) ?? ZERO) - (toUnits(scenario.reserve_requirement) ?? ZERO);
    return { kind: "total", message: `The total is over the treasury minus the reserve (${formatUnits(lendable)} ${unit} can be lent).` };
  }
  return { kind: "general", message };
}

export const AMOUNT_PATTERN = /^\d+(?:\.\d{1,4})?$/;
