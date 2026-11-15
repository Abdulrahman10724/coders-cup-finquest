"use client";

import { useCallback, useEffect, useState } from "react";
import { round3ScoringApi } from "@/lib/api/client";
import type { ScoreSummary } from "./score-session";

export function useRound3Score(active: boolean) {
  const [summary, setSummary] = useState<ScoreSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = await round3ScoringApi.summary();
      setSummary(next);
    } catch (caught) {
      setSummary(null);
      setError(caught instanceof Error ? caught.message : "Competition score is unavailable.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) void reload();
  }, [active, reload]);

  return { summary, loading, error, reload };
}
