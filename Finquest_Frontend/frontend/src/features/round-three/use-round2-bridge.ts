"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { financeApi } from "@/lib/api/client";
import {
  contractsFromHandoff,
  filterBorrowersByUnlock,
  persistUnlockState,
  readStoredContracts,
  readUnlockedSlugs,
  requiredBorrowerCount,
  type BorrowerContract,
  type Round2Handoff,
} from "./studio/round2-bridge";
import type { BorrowerRecord } from "./studio/constants";

export interface Round2BridgeState {
  loading: boolean;
  error: string;
  handoff: Round2Handoff | null;
  contracts: BorrowerContract[];
  unlockedSlugs: string[] | null;
  borrowers: BorrowerRecord[];
  requiredBorrowers: number;
  unusedRound2Allocation: number | null;
  totalAllocated: number | null;
  reload: () => Promise<void>;
}

function asNumber(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value));
  return Number.isFinite(n) ? n : null;
}

export function useRound2Bridge(active: boolean): Round2BridgeState {
  const [handoff, setHandoff] = useState<Round2Handoff | null>(null);
  const [loading, setLoading] = useState(Boolean(active));
  const [error, setError] = useState("");
  const [cachedSlugs, setCachedSlugs] = useState<string[] | null>(() => readUnlockedSlugs());
  const [cachedContracts, setCachedContracts] = useState<BorrowerContract[]>(() =>
    readStoredContracts(),
  );

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = (await financeApi.handoff()) as Round2Handoff;
      const contracts = contractsFromHandoff(payload);
      persistUnlockState(contracts);
      setHandoff(payload);
      setCachedContracts(contracts);
      setCachedSlugs(contracts.map((c) => c.slug));
    } catch (reason) {
      const message =
        reason instanceof Error ? reason.message : "Round 2 handoff is unavailable.";
      setError(message);
      // Keep any previously persisted unlock state so refresh does not re-show all six.
      setCachedSlugs(readUnlockedSlugs());
      setCachedContracts(readStoredContracts());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) void reload();
  }, [active, reload]);

  const unlockedSlugs = cachedSlugs;
  const contracts = cachedContracts;

  const borrowers = useMemo(
    () =>
      // While the first handoff is loading, hide the desk rather than flashing all six.
      filterBorrowersByUnlock(unlockedSlugs, !loading && unlockedSlugs == null),
    [loading, unlockedSlugs],
  );

  return {
    loading,
    error,
    handoff,
    contracts,
    unlockedSlugs,
    borrowers,
    requiredBorrowers: requiredBorrowerCount(unlockedSlugs),
    unusedRound2Allocation:
      asNumber(handoff?.unusedRound2Allocation ?? handoff?.remainingTreasury) ?? null,
    totalAllocated: asNumber(handoff?.totalAllocated) ?? null,
    reload,
  };
}
