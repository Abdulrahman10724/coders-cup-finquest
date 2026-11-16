"use client";

import { useEffect, useState } from "react";
import { useCompetition } from "@/features/competition/competition-provider";
import { RoundOneAuditInterface } from "@/features/round-one/round-one-audit";
import { RoundVisualStory } from "@/components/cinema/RoundVisualStory";
import { ROUND_ACCESS_CHANGED_EVENT, competitionApi } from "@/lib/api/client";
import type { Challenge, RoundDetail } from "@/types/api";

export function RoundOnePageClient() {
  const { rounds, me, refreshRounds, refreshRoundAccess } = useCompetition();
  const summary = rounds.find((round) => round.sequence === 1);
  const [detail, setDetail] = useState<RoundDetail>();

  const [showCinematic, setShowCinematic] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      if (localStorage.getItem("finquest_r1_completed_badge") === "true") return false;
      if (
        sessionStorage.getItem("finquest_r1_cinematic_seen") === "true" ||
        localStorage.getItem("finquest_r1_cinematic_seen") === "true"
      ) {
        return false;
      }
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("cinematic") === "false") return false;
      return true;
    } catch {
      return true;
    }
  });

  const handleCinematicComplete = () => {
    try {
      sessionStorage.setItem(`finquest_r1_cinematic_seen_${summary?.id || "r1"}`, "true");
      sessionStorage.setItem("finquest_r1_cinematic_seen", "true");
      localStorage.setItem("finquest_r1_cinematic_seen", "true");
      if (typeof window !== "undefined" && window.history?.replaceState) {
        const url = new URL(window.location.href);
        url.searchParams.delete("cinematic");
        window.history.replaceState({}, "", url.pathname + (url.search ? url.search : ""));
      }
    } catch {
      // ignore
    }
    setShowCinematic(false);
  };

  useEffect(() => {
    if (!summary) return;
    competitionApi
      .round(summary.id)
      .then(setDetail)
      .catch(() => {
        // Preserve the existing visual fallback when released detail is unavailable.
      });
  }, [summary]);

  const challenge = detail?.challenges[0] || (summary ? {
    id: "40000000-0000-0000-0000-000000000001",
    round_id: summary.id,
    title: "The Cursed Ledger Audit",
    sequence: 1,
    configuration: {},
    evaluation_criteria: [],
  } as unknown as Challenge : undefined);
  const teamName = me?.team?.name || me?.profile?.display_name || "TEAM 14";

  if (showCinematic && summary?.state !== "completed" && summary?.state !== "closed") {
    return <RoundVisualStory round={1} onComplete={handleCinematicComplete} />;
  }

  return (
    <RoundOneAuditInterface
      round={summary}
      challenge={challenge}
      teamName={teamName}
      onReplayCinematic={() => setShowCinematic(true)}
      onRoundCompleted={() => {
        void refreshRounds?.();
        void refreshRoundAccess?.();
        try {
          window.dispatchEvent(new Event(ROUND_ACCESS_CHANGED_EVENT));
        } catch {
          // ignore
        }
      }}
    />
  );
}
