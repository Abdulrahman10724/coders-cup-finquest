"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, financeApi, treasuryApi } from "@/lib/api/client";
import type { InvestigationNote, RoundTwoContract, RoundTwoDraft, RoundTwoScenario, StrategyRecord, TreasuryEvidence, TreasuryToolRegistry } from "@/types/api";

export function useTreasuryWorkspace() {
  const [scenario, setScenario] = useState<RoundTwoScenario>();
  const [draft, setDraft] = useState<RoundTwoDraft>();
  const [contract, setContract] = useState<RoundTwoContract>();
  const [registry, setRegistry] = useState<TreasuryToolRegistry>();
  const [evidence, setEvidence] = useState<TreasuryEvidence[]>([]);
  const [notes, setNotes] = useState<InvestigationNote[]>([]);
  const [strategies, setStrategies] = useState<StrategyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reloadSupportingData = useCallback(async (signal?: AbortSignal) => {
    const [evidenceRows, noteRows, strategyRows] = await Promise.all([
      treasuryApi.evidence(signal), treasuryApi.notes(undefined, undefined, signal), treasuryApi.strategies(signal),
    ]);
    setEvidence(evidenceRows); setNotes(noteRows); setStrategies(strategyRows);
  }, []);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError("");
    try {
      const [nextScenario, nextDraft, nextRegistry] = await Promise.all([
        financeApi.scenario(signal), financeApi.draft(signal), treasuryApi.tools(signal),
      ]);
      setScenario(nextScenario); setDraft(nextDraft); setRegistry(nextRegistry);
      const [contractResult] = await Promise.allSettled([financeApi.contract(signal), reloadSupportingData(signal)]);
      if (contractResult.status === "fulfilled") setContract(contractResult.value);
      else if (!(contractResult.reason instanceof ApiError && contractResult.reason.status === 404)) throw contractResult.reason;
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(reason instanceof Error ? reason.message : "The Round 2 treasury could not be opened.");
    } finally { setLoading(false); }
  }, [reloadSupportingData]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => { if (!controller.signal.aborted) void load(controller.signal); });
    return () => controller.abort();
  }, [load]);

  return {
    scenario, draft, contract, registry, evidence, notes, strategies, loading, error,
    setDraft, setContract, setNotes, setStrategies,
    reload: () => load(), reloadSupportingData,
  };
}
