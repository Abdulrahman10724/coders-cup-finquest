"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ApiError, ROUND_ACCESS_CHANGED_EVENT, authorityApi, competitionApi } from "@/lib/api/client";
import { createClient } from "@/lib/supabase/client";
import { claimBrowserStorageForTeam } from "@/lib/team-storage";
import type { MeResponse, RoundAccessState, RoundSummary, StoryEvent } from "@/types/api";

interface CompetitionContextValue {
  me: MeResponse; rounds: RoundSummary[]; messages: StoryEvent[]; activeRound?: RoundSummary;
  roundAccess: RoundAccessState;
  refreshMessages: () => Promise<void>; refreshRounds: () => Promise<void>;
  refreshRoundAccess: () => Promise<void>;
}
const CompetitionContext = createContext<CompetitionContextValue | null>(null);

export function CompetitionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse>();
  const [rounds, setRounds] = useState<RoundSummary[]>([]);
  const [messages, setMessages] = useState<StoryEvent[]>([]);
  const [roundAccess, setRoundAccess] = useState<RoundAccessState>();
  const [error, setError] = useState("");
  const refreshMessages = useCallback(async () => setMessages(await competitionApi.story()), []);
  const refreshRounds = useCallback(async () => setRounds(await competitionApi.rounds()), []);
  const refreshRoundAccess = useCallback(async () => {
    const access = await competitionApi.roundAccess(3);
    setRoundAccess(access);
  }, []);
  const signOut = useCallback(async () => {
    try { sessionStorage.removeItem("finquest-welcome-deadline"); await createClient().auth.signOut({ scope: "local" }); }
    finally { router.replace("/login"); router.refresh(); }
  }, [router]);

  useEffect(() => {
    let current = true;
    competitionApi.bootstrap()
      .then((payload) => { if (current) { claimBrowserStorageForTeam(payload.me.team?.id); setMe(payload.me); setRounds(payload.rounds); setMessages(payload.story_events); setRoundAccess(payload.round_access); } })
      .catch(async (reason: unknown) => {
        if (!current) return;
        if (reason instanceof ApiError && reason.status === 401) { void signOut(); return; }
        if (reason instanceof ApiError && reason.status === 403) {
          try {
            const authority = await authorityApi.resolve();
            if (current && authority.account_type === "admin") router.replace("/admin");
            return;
          }
          catch { /* preserve the participant-facing authorization error */ }
        }
        setError(reason instanceof Error ? reason.message : "Competition data could not be loaded.");
      });
    return () => { current = false; };
  }, [router, signOut]);

  useEffect(() => {
    let inFlight = false;
    const sync = () => {
      if (document.visibilityState !== "visible" || inFlight) return;
      inFlight = true;
      void Promise.all([refreshMessages(), refreshRounds()])
        .catch(() => undefined)
        .finally(() => { inFlight = false; });
    };
    const timer = window.setInterval(() => {
      sync();
    }, 10_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshMessages, refreshRounds]);

  // A sealed round changes this team's progression: refresh it immediately.
  useEffect(() => {
    const onChanged = () => {
      void Promise.all([refreshRoundAccess(), refreshRounds()]).catch(() => undefined);
    };
    window.addEventListener(ROUND_ACCESS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(ROUND_ACCESS_CHANGED_EVENT, onChanged);
  }, [refreshRoundAccess, refreshRounds]);

  const value = useMemo(() => me && roundAccess ? ({
    me,
    rounds,
    messages,
    roundAccess,
    activeRound: roundAccess.progression_enforced
      ? rounds.find((round) => round.sequence === roundAccess.current_allowed_round)
      : rounds.find((round) => round.state === "active"),
    refreshMessages,
    refreshRounds,
    refreshRoundAccess,
  }) : null,
    [me, rounds, messages, roundAccess, refreshMessages, refreshRounds, refreshRoundAccess]);
  if (error) return <main className="state-screen"><div className="state-panel"><h1>Vault connection interrupted</h1><p>{error}</p><div className="state-actions"><button className="button button-outline" onClick={() => location.reload()}>Try again</button><button className="button button-ghost" onClick={() => void signOut()}>Sign out</button></div></div></main>;
  if (!value) return <main className="state-screen" aria-busy="true"><div className="vault-loader" aria-hidden="true" /><p>Opening your investigation vault…</p></main>;
  return <CompetitionContext.Provider value={value}>{children}</CompetitionContext.Provider>;
}

/** Competition context when rendered inside the provider, otherwise null. */
export function useOptionalCompetition() {
  return useContext(CompetitionContext);
}

export function useCompetition() {
  const value = useContext(CompetitionContext);
  if (!value) throw new Error("useCompetition must be used inside CompetitionProvider");
  return value;
}
