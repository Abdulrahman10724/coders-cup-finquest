"use client";

// Development-only visual harness for the Cart Line. Not reachable in production builds.
import { useState } from "react";
import type { InvestigationNote, RoundTwoContract, RoundTwoDraft, RoundTwoScenario, StrategyRecord, TreasuryToolRegistry } from "@/types/api";
import { CartLine, type TreasuryState } from "./treasury-workspace";

const borrowers = [
  ["borrower-a", "Borrower A · Apothecary Guild", "275"], ["borrower-b", "Borrower B · Broomworks", "180"],
  ["borrower-c", "Borrower C · Owl Post Co.", "120"], ["borrower-d", "Borrower D · Diagon Lamps", "75"],
] as const;

const scenario: RoundTwoScenario = {
  id: "scenario", content_version_id: "v", content_key: "preview", content_version: 2, ruleset_version: "treasury-v2",
  round_id: "r2", challenge_id: "c", currency_unit: "G", treasury_amount: "600.0000", amount_policy: "integer", allow_partial: true,
  minimum_loan: "0", maximum_loan: "350", reserve_requirement: "50", interest_policy: {}, required_submission_fields: [],
  borrowers: borrowers.map(([key, name, requested], i) => ({ id: key, key, name, requested_amount: requested, minimum_loan: i === 1 ? "40" : "0", maximum_loan: null, dataset_id: null,
    context: i === 0 ? { summary: "Requests working capital to restock potion ingredients before the winter season." } : {} })),
};

const draft: RoundTwoDraft = {
  id: "draft", team_id: "team", scenario_id: "scenario", content_version_id: "v",
  allocations: { "borrower-a": "200", "borrower-b": "100", "borrower-c": "0", "borrower-d": "75" },
  justification: "Allocations follow the released cash-flow records.", evidence_references: [], revision: 7, updated_at: "2026-11-05T09:00:00Z",
  calculations: { total_allocated: "375", remaining_treasury: "225", treasury_utilization: "0.625", borrower_shortfalls: { "borrower-a": "75", "borrower-b": "80", "borrower-c": "120", "borrower-d": "0" } },
};

const toolDefs = [
  ["veritaserum", "Veritaserum Desk"], ["pensieve", "Pensieve of Accounts"], ["griphook", "Griphook's Records Desk"], ["marauders-map", "Marauder's Map"],
  ["goblins-balance", "Goblin's Balance"], ["time-turner", "Time-Turner Strategies"], ["wizengamot", "Wizengamot Hearing"], ["ministry-audit", "Ministry Audit"], ["snape-clues", "Sealed Clues"],
] as const;
const registry: TreasuryToolRegistry = {
  scenario_id: "scenario", content_version_id: "v", content_version: 2,
  tools: toolDefs.map(([key, title], i) => ({ id: key, key, title, status: i === 8 ? "locked" : "available", interaction_type: "view", description: `${title} for released records.`, icon_key: null, content_version: 2, capabilities: [], available_actions: [] })),
};

export function CartLinePreview({ sealed }: { sealed: boolean }) {
  const [d, setDraft] = useState(draft);
  const [contract, setContract] = useState<RoundTwoContract | undefined>(sealed ? {
    id: "contract", team_id: "team", scenario_id: "scenario", content_version_id: "v", draft_revision: 7, currency_unit: "G", treasury_amount: "600", total_allocated: "375",
    remaining_treasury: "225", treasury_utilization: "0.625", justification: draft.justification, evidence_references: [], evaluation_status: "pending", finalized_at: "2026-11-05T10:12:00Z",
    baseline_id: "b", lines: borrowers.map(([key, , requested]) => ({ borrower_id: key, borrower_key: key, requested_amount: requested, approved_amount: draft.allocations[key], shortfall: draft.calculations.borrower_shortfalls[key] })),
  } : undefined);
  const [notes, setNotes] = useState<InvestigationNote[]>([]);
  const [strategies, setStrategies] = useState<StrategyRecord[]>([]);
  const state: TreasuryState = {
    scenario, draft: d, contract, registry, evidence: [], notes, strategies, loading: false, error: "",
    setDraft: setDraft as TreasuryState["setDraft"], setContract: setContract as TreasuryState["setContract"],
    setNotes, setStrategies, reload: async () => undefined, reloadSupportingData: async () => undefined,
  };
  return <CartLine state={state}/>;
}
