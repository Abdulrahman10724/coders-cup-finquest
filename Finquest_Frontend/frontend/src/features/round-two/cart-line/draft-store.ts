"use client";

import { useSyncExternalStore } from "react";
import type { RoundTwoDraft } from "@/types/api";

/**
 * Local, unsaved edits to the team draft. Components subscribe to a single field,
 * so typing into one borrower's ticket re-renders only that ticket and its ledger row.
 * The backend draft stays the only source of official totals.
 */
export type DraftEdits = {
  allocations: Record<string, string>;
  justification: string;
  evidence: string[];
  dirty: boolean;
};

export type DraftStore = ReturnType<typeof createDraftStore>;

export function createDraftStore() {
  let state: DraftEdits = { allocations: {}, justification: "", evidence: [], dirty: false };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());
  return {
    get: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => listeners.delete(listener); },
    /** Replace local edits with the official draft (after load, save, restore or reload). */
    reset(draft: RoundTwoDraft, borrowerKeys: string[]) {
      state = {
        allocations: Object.fromEntries(borrowerKeys.map((key) => [key, draft.allocations[key] ?? "0"])),
        justification: draft.justification,
        evidence: [...draft.evidence_references],
        dirty: false,
      };
      emit();
    },
    setAllocation(key: string, value: string) {
      if (state.allocations[key] === value) return;
      state = { ...state, allocations: { ...state.allocations, [key]: value }, dirty: true };
      emit();
    },
    setJustification(value: string) { state = { ...state, justification: value, dirty: true }; emit(); },
    toggleEvidence(id: string) {
      const evidence = state.evidence.includes(id) ? state.evidence.filter((e) => e !== id) : [...state.evidence, id];
      state = { ...state, evidence, dirty: true };
      emit();
    },
  };
}

export function useDraftField<T>(store: DraftStore, select: (state: DraftEdits) => T): T {
  return useSyncExternalStore(store.subscribe, () => select(store.get()), () => select(store.get()));
}
