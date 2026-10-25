"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock3, Database, Film, LockKeyhole, ShieldAlert } from "lucide-react";
import { InlineError, PageHeading, StatusMark, formatDate } from "@/components/competition/shared";
import { useCompetition } from "@/features/competition/competition-provider";
import { competitionApi } from "@/lib/api/client";
import type { RoundDetail } from "@/types/api";

export function RoundBoundary({ sequence }: { sequence: 2 | 3 }) {
  const { rounds } = useCompetition();
  const summary = rounds.find((round) => round.sequence === sequence);
  const [detail, setDetail] = useState<RoundDetail>();
  const [error, setError] = useState("");
  const locked = !summary || ["locked", "upcoming"].includes(summary.state);

  useEffect(() => {
    if (!summary || locked) return;
    competitionApi.round(summary.id).then(setDetail).catch((reason) => {
      setError(reason instanceof Error ? reason.message : "The round dossier is unavailable.");
    });
  }, [locked, summary]);

  if (!summary) return <div className="content-skeleton" />;

  return <div className={`round-boundary round-boundary-${sequence}`}>
    <PageHeading title={summary.title} description={summary.story_summary} action={<div className="flex items-center gap-3"><StatusMark state={summary.state} />{!locked ? <Link className="button button-outline" href={`/rounds/${summary.id}/cinematic`}><Film aria-hidden="true" />Replay story</Link> : null}</div>} />
    <section className="round-command">
      <div>
        <span className="round-command-mark">0{sequence}</span>
        <p className="section-kicker">Official competition ledger</p>
        <h2>{locked ? "This chamber remains sealed." : summary.objective}</h2>
        <p>{locked ? "Organizers control access and timing. This route cannot bypass the backend round lock." : "The interaction board is prepared for the later deterministic simulation phase. Only released challenge submissions are official in this phase."}</p>
      </div>
      <dl>
        <div><dt>State</dt><dd>{summary.state}</dd></div>
        <div><dt>Official close</dt><dd>{formatDate(summary.ends_at)}</dd></div>
        <div><dt>Filed findings</dt><dd>{summary.submitted_count} / {summary.challenge_count}</dd></div>
      </dl>
    </section>

    {locked ? <section className="locked-panel"><LockKeyhole aria-hidden="true" /><h2>Round access is locked</h2><p>Return to the mission register for the current official round.</p><Link className="button button-outline" href="/rounds">View mission chronology</Link></section> : null}
    {error ? <InlineError message={error} /> : null}
    {!locked && !detail && !error ? <div className="content-skeleton" /> : null}
    {detail ? <>
      <section className="simulation-boundary"><ShieldAlert aria-hidden="true" /><div><h2>Simulation boundary</h2><p>Financial choices on this screen are not yet an official submission mechanism. Use only the released challenge dossiers below; no liquidity, lending, or crisis outcome is fabricated.</p></div><span><Clock3 aria-hidden="true" /> Engine pending</span></section>
      <section className="challenge-register"><header><p className="section-kicker">Released work</p><h2>Official challenge dossiers</h2></header>
        {detail.challenges.length ? detail.challenges.map((challenge) => <article key={challenge.id}><div><span>{challenge.provider}</span><h3>{challenge.title}</h3><p>{challenge.description}</p></div><div>{challenge.dataset_id ? <span><Database aria-hidden="true" /> Dataset attached</span> : null}<Link className="button button-outline" href={`/challenges/${challenge.id}`}>Open dossier <ArrowRight aria-hidden="true" /></Link></div></article>) : <p className="empty-copy">No challenge has been released for this round.</p>}
      </section>
    </> : null}
  </div>;
}
