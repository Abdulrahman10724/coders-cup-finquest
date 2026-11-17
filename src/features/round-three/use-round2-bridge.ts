"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { episodeApi, financeApi } from "@/lib/api/client";
import {
  clearUnlockState,
  contractsFromHandoff,
  filterBorrowersByUnlock,
  persistUnlockState,
  requiredBorrowerCount,
  withDay15Balances,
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
  // Do not seed from localStorage — backend handoff is authoritative.
  const [cachedSlugs, setCachedSlugs] = useState<string[] | null>(null);
  const [cachedContracts, setCachedContracts] = useState<BorrowerContract[]>([]);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = (await financeApi.handoff()) as Round2Handoff;
      // Round 2 sends the full contractual repayment; Round 3 negotiates the Day-15 balance.
      const serverBalances = await episodeApi
        .list()
        .then((list) =>
          Object.fromEntries(list.borrowers.map((item) => [item.borrower_id, Number(item.outstanding)])),
        )
        .catch(() => null);
      const contracts = withDay15Balances(contractsFromHandoff(payload), serverBalances);
      persistUnlockState(contracts);
      setHandoff(payload);
      setCachedContracts(contracts);
      setCachedSlugs(contracts.map((c) => c.slug));
    } catch (reason) {
      const message =
        reason instanceof Error ? reason.message : "Round 2 handoff is unavailable.";
      setError(message);
      // Failed handoff must not keep stale unlock data as if it were current.
      clearUnlockState();
      setHandoff(null);
      setCachedSlugs([]);
      setCachedContracts([]);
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
      // While loading or when unlock is unknown, show nobody (never fall back to all six).
      filterBorrowersByUnlock(unlockedSlugs, false),
    [unlockedSlugs],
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
