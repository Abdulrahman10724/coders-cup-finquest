"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Database } from "lucide-react";
import { competitionApi } from "@/lib/api/client";
import type { RoundDetail } from "@/types/api";
import { InlineError, PageHeading, StatusMark, formatDate } from "@/components/competition/shared";

export default function RoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params); const [round,setRound] = useState<RoundDetail>(); const [error,setError] = useState("");
  useEffect(() => { competitionApi.round(id).then(setRound).catch(reason => setError(reason instanceof Error ? reason.message : "Mission unavailable.")); }, [id]);
  if (error) return <InlineError message={error} />;
  if (!round) return <div className="content-skeleton" aria-label="Loading mission" />;
  return <><Link href="/rounds" className="back-link"><ArrowLeft aria-hidden="true" /> Mission chronology</Link><PageHeading title={round.title} description={round.story_summary} action={<StatusMark state={round.state} />} />
    <section className="round-brief"><div><p className="section-kicker">Official objective</p><h2>{round.objective}</h2></div><dl><div><dt>Released challenges</dt><dd>{round.challenge_count}</dd></div><div><dt>Filed findings</dt><dd>{round.submitted_count}</dd></div><div><dt>Deadline</dt><dd>{formatDate(round.ends_at)}</dd></div></dl></section>
    <section className="challenge-register"><header><p className="section-kicker">Mission register</p><h2>Available challenges</h2></header>{round.challenges.map(challenge => <article key={challenge.id}><div><span>{challenge.provider}</span><h3>{challenge.title}</h3><p>{challenge.description}</p></div><div>{challenge.dataset_id ? <span><Database aria-hidden="true" /> Dataset attached</span> : null}<Link className="button button-outline" href={`/challenges/${challenge.id}`}>Open dossier <ArrowRight aria-hidden="true" /></Link></div></article>)}</section>
  </>;
}
