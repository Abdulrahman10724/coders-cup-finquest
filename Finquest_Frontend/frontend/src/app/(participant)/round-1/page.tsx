"use client";

import { useEffect, useState } from "react";
import { InlineError, PageHeading, StatusMark } from "@/components/competition/shared";
import { useCompetition } from "@/features/competition/competition-provider";
import { RoundOneWorkspace } from "@/features/rounds/round-one-workspace";
import { competitionApi } from "@/lib/api/client";
import type { RoundDetail } from "@/types/api";

export default function Round1Page() {
  const { rounds } = useCompetition();
  const summary = rounds.find((round) => round.sequence === 1);
  const [detail, setDetail] = useState<RoundDetail>();
  const [error, setError] = useState("");
  const locked = !summary || ["locked", "upcoming"].includes(summary.state);

  useEffect(() => {
    if (!summary || locked) return;
    competitionApi.round(summary.id).then(setDetail).catch((reason) => setError(reason instanceof Error ? reason.message : "Round I is unavailable."));
  }, [locked, summary]);

  if (!summary) return <div className="content-skeleton" />;
  const challenge = detail?.challenges[0];

  return <div className="round-one-live">
    <PageHeading title={summary.title} description={summary.story_summary} action={<StatusMark state={summary.state} />} />
    {locked ? <section className="locked-panel"><h2>Round access is locked</h2><p>The backend has not released this round.</p></section> : null}
    {error ? <InlineError message={error} /> : null}
    {!locked && !detail && !error ? <div className="content-skeleton" /> : null}
    {detail && !challenge ? <p className="empty-copy">No challenge has been released for Round I.</p> : null}
    {challenge ? <>
      <RoundOneWorkspace round={summary} challenge={challenge} />
    </> : null}
  </div>;
}
