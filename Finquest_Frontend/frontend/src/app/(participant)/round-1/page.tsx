"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Database, Play, ScrollText } from "lucide-react";
import { InlineError, PageHeading, StatusMark, formatDate } from "@/components/competition/shared";
import { useCompetition } from "@/features/competition/competition-provider";
import { SubmissionWorkbench } from "@/features/submissions/submission-workbench";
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
    <section className="round-command"><div><span className="round-command-mark">01</span><p className="section-kicker">Ledger investigation</p><h2>{summary.objective}</h2><p>Challenge content, deadlines, datasets, drafts, evidence and final submissions below come from the official competition API.</p></div><dl><div><dt>Official close</dt><dd>{formatDate(summary.ends_at)}</dd></div><div><dt>Filed findings</dt><dd>{summary.submitted_count} / {summary.challenge_count}</dd></div></dl></section>
    {locked ? <section className="locked-panel"><h2>Round access is locked</h2><p>The backend has not released this round.</p></section> : null}
    {error ? <InlineError message={error} /> : null}
    {!locked && !detail && !error ? <div className="content-skeleton" /> : null}
    {detail && !challenge ? <p className="empty-copy">No challenge has been released for Round I.</p> : null}
    {challenge ? <>
      <article className="mission-briefing"><div className="briefing-header"><ScrollText aria-hidden="true"/><span>Issued by<strong>{challenge.provider}</strong></span><time>Due {formatDate(challenge.deadline)}</time></div><div className="briefing-copy"><p className="section-kicker">Mission dossier</p><h2>{challenge.title}</h2><p>{challenge.briefing}</p></div><div className="briefing-columns"><section><h2>Required deliverables</h2><ul>{challenge.deliverables.map((item)=><li key={item}><CheckCircle2 aria-hidden="true"/>{item}</li>)}</ul></section><section><h2>Evaluation criteria</h2><ul>{challenge.evaluation_criteria.map((item)=><li key={item}><CheckCircle2 aria-hidden="true"/>{item}</li>)}</ul></section></div>{challenge.dataset_id ? <Link className="dataset-ribbon" href={`/datasets?dataset=${challenge.dataset_id}`}><Database aria-hidden="true"/><span>Authorized evidence package<strong>Preview or download the released dataset</strong></span><ArrowRight aria-hidden="true" /></Link> : null}</article>
      <section className="execution-boundary"><Play aria-hidden="true"/><div><h2>Python execution is not available in this phase</h2><p>Upload Python or notebook evidence below. Code is never executed inside the API server, and no simulated output or test result is shown.</p></div><button className="button button-outline" disabled>Runner unavailable</button></section>
      <SubmissionWorkbench challenge={challenge} />
    </> : null}
  </div>;
}
