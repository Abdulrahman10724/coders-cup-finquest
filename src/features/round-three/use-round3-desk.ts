"use client";

import { useCallback, useEffect, useState } from "react";
import { assetLiquidationApi, borrowerNegotiationApi, round3ScoringApi } from "@/lib/api/client";
import type { LiquidationEvaluation, LiquidationLiquidity } from "./asset-session";
import type { BorrowerInbox, TeamScoreReport } from "./borrower-session";
import type { ScoreSummary } from "./score-session";

export interface Round3Desk {
  liquidity: LiquidationLiquidity;
  evaluation: LiquidationEvaluation | null;
  inbox: BorrowerInbox;
  scores: TeamScoreReport | null;
  competition: ScoreSummary | null;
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
    // Isolate failures: a 403/503 on liquidity must not block the borrower inbox,
    // and score-summary must never take down the desks.
    const [liquidityResult, inboxResult, scores, evaluation, competition] = await Promise.all([
      assetLiquidationApi.liquidity().then((value) => ({ ok: true as const, value })).catch((reason) => ({ ok: false as const, reason })),
      borrowerNegotiationApi.inbox().then((value) => ({ ok: true as const, value })).catch((reason) => ({ ok: false as const, reason })),
      borrowerNegotiationApi.scores().catch(() => null),
      assetLiquidationApi.evaluation().catch(() => null),
      round3ScoringApi.summary().catch(() => null),
    ]);

    if (!liquidityResult.ok && !inboxResult.ok) {
      setDesk(null);
      const reason = liquidityResult.reason instanceof Error
        ? liquidityResult.reason.message
        : inboxResult.reason instanceof Error
          ? inboxResult.reason.message
          : "Round 3 desk status is unavailable.";
      setError(reason);
      return;
    }

    const messages: string[] = [];
    if (!liquidityResult.ok && liquidityResult.reason instanceof Error) messages.push(liquidityResult.reason.message);
    if (!inboxResult.ok && inboxResult.reason instanceof Error) messages.push(inboxResult.reason.message);

    // Partial desk keeps navigation working when only one track's API is down.
    setDesk({
      liquidity: liquidityResult.ok
        ? liquidityResult.value
        : {
            current_liquidity: "0.0000",
            liquidity_target: null,
            remaining_liquidity_gap: null,
            assets_investigated: 0,
            investigation_credits_remaining: 0,
            investigation_limit: 0,
            assets_sold: 0,
            sale_allowance_remaining: 0,
            max_sales: 0,
            minimum_sales_for_completion: 0,
            subround_status: "unavailable",
            evaluation_horizon_years: 2,
            completed: false,
          },
      inbox: inboxResult.ok ? inboxResult.value : { borrowers: [], assigned_count: 0 },
      scores,
      evaluation,
      competition,
    });
    setError(messages.join(" · "));
  }, []);

  useEffect(() => {
    if (active) void reload();
  }, [active, reload]);

  // Keep desk cash/completion aligned after asset sales or investigation unlocks.
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const onChange = () => {
      void reload();
    };
    window.addEventListener("r3_auction_state_changed", onChange);
    return () => window.removeEventListener("r3_auction_state_changed", onChange);
  }, [active, reload]);

  return { desk, error, reload };
}
