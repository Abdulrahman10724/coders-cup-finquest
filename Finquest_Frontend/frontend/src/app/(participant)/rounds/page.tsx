"use client";
import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { PageHeading, StatusMark, formatDate } from "@/components/competition/shared";
import { useCompetition } from "@/features/competition/competition-provider";

export default function RoundsPage() {
  const { rounds } = useCompetition();
  return <><PageHeading title="Mission chronology" description="Three linked investigations. Access and timing are issued by the official competition ledger." />
    <div className="round-ledger">{rounds.map(round => {
      const locked = ["locked","upcoming"].includes(round.state);
      return <article key={round.id} className={`round-ledger-item round-tone-${round.sequence}`}><div className="round-index">0{round.sequence}</div><div className="round-ledger-copy"><StatusMark state={round.state} /><h2>{round.title}</h2><p>{round.story_summary}</p><dl><div><dt>Objective</dt><dd>{round.objective}</dd></div><div><dt>Official close</dt><dd>{formatDate(round.ends_at)}</dd></div></dl></div><div className="round-ledger-action">{locked ? <><LockKeyhole aria-hidden="true" /><span>Access controlled by organizers</span></> : <Link className="button button-outline" href={`/rounds/${round.id}`}>View mission <ArrowRight aria-hidden="true" /></Link>}</div></article>;
    })}</div></>;
}
