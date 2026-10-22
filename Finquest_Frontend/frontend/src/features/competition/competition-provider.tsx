"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ApiError, competitionApi } from "@/lib/api/client";
import type { MeResponse, RoundSummary, StoryEvent } from "@/types/api";

interface CompetitionContextValue {
  me: MeResponse; rounds: RoundSummary[]; messages: StoryEvent[]; activeRound?: RoundSummary;
  refreshMessages: () => Promise<void>; refreshRounds: () => Promise<void>;
}
const CompetitionContext = createContext<CompetitionContextValue | null>(null);

export function CompetitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse>();
  const [rounds, setRounds] = useState<RoundSummary[]>([]);
  const [messages, setMessages] = useState<StoryEvent[]>([]);
  const [error, setError] = useState("");
  const refreshMessages = useCallback(async () => setMessages(await competitionApi.story()), []);
  const refreshRounds = useCallback(async () => setRounds(await competitionApi.rounds()), []);

  useEffect(() => {
    let current = true;
    Promise.all([competitionApi.me(), competitionApi.rounds(), competitionApi.story()])
      .then(([identity, roundData, eventData]) => { if (current) { setMe(identity); setRounds(roundData); setMessages(eventData); } })
      .catch((reason: unknown) => {
        if (!current) return;
        if (reason instanceof ApiError && reason.status === 401) { router.replace("/login"); return; }
        setError(reason instanceof Error ? reason.message : "Competition data could not be loaded.");
      });
    return () => { current = false; };
  }, [router]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void Promise.all([refreshMessages(), refreshRounds()]).catch(() => undefined);
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [refreshMessages, refreshRounds]);

  const value = useMemo(() => me ? ({ me, rounds, messages, activeRound: rounds.find(round => round.state === "active"), refreshMessages, refreshRounds }) : null,
    [me, rounds, messages, refreshMessages, refreshRounds]);
  if (error) return <main className="state-screen"><div className="state-panel"><h1>Vault connection interrupted</h1><p>{error}</p><button className="button button-outline" onClick={() => location.reload()}>Try again</button></div></main>;
  if (!value) return <main className="state-screen" aria-busy="true"><div className="vault-loader" aria-hidden="true" /><p>Opening your investigation vault…</p></main>;
  return <CompetitionContext.Provider value={value}>{children}</CompetitionContext.Provider>;
}

export function useCompetition() {
  const value = useContext(CompetitionContext);
  if (!value) throw new Error("useCompetition must be used inside CompetitionProvider");
  return value;
}
