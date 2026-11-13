"use client";

import { useCallback, useEffect, useState } from "react";
import { assetLiquidationApi, borrowerNegotiationApi } from "@/lib/api/client";
import type { LiquidationEvaluation, LiquidationLiquidity } from "./asset-session";
import type { BorrowerInbox, TeamScoreReport } from "./borrower-session";

export interface Round3Desk {
  liquidity: LiquidationLiquidity;
  evaluation: LiquidationEvaluation | null;
  inbox: BorrowerInbox;
  scores: TeamScoreReport | null;
}

export type TrackStatus = "not started" | "in progress" | "completed";

export function trackStatus(started: boolean, done: boolean): TrackStatus {
  if (done) return "completed";
  if (started) return "in progress";
  return "not started";
}

export function useRound3Desk(active: boolean) {
  const [desk, setDesk] = useState<Round3Desk | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setError("");
    try {
      const [liquidity, inbox, scores, evaluation] = await Promise.all([
        assetLiquidationApi.liquidity(),
        borrowerNegotiationApi.inbox(),
        borrowerNegotiationApi.scores().catch(() => null),
        assetLiquidationApi.evaluation().catch(() => null),
      ]);
      setDesk({ liquidity, inbox, scores, evaluation });
    } catch (caught) {
      setDesk(null);
      setError(caught instanceof Error ? caught.message : "Round 3 desk status is unavailable.");
    }
  }, []);

  useEffect(() => {
    if (active) void reload();
  }, [active, reload]);

  return { desk, error, reload };
}
