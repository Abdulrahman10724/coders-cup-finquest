"use client";

import { useEffect, useState } from "react";
import { useCompetition } from "@/features/competition/competition-provider";
import { RoundOneAuditInterface } from "@/features/round-one/round-one-audit";
import { competitionApi } from "@/lib/api/client";
import type { Challenge, RoundDetail } from "@/types/api";

export function RoundOnePageClient() {
  const { rounds, me } = useCompetition();
  const summary = rounds.find((round) => round.sequence === 1);
  const [detail, setDetail] = useState<RoundDetail>();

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

  return <RoundOneAuditInterface round={summary} challenge={challenge} teamName={teamName} />;
}
