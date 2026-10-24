"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Database } from "lucide-react";
import { competitionApi } from "@/lib/api/client";
import type { Challenge } from "@/types/api";
import { InlineError, PageHeading, formatDate } from "@/components/competition/shared";

export default function ChallengesPage() {
  const [items,setItems] = useState<Challenge[]>(); const [error,setError] = useState("");
  useEffect(() => { competitionApi.challenges().then(setItems).catch(reason => setError(reason instanceof Error ? reason.message : "Challenges unavailable.")); }, []);
  return <><PageHeading title="Challenge dossiers" description="Only released mission files appear here. Technical requirements and narrative context remain clearly separated." />
    {error ? <InlineError message={error} /> : !items ? <div className="content-skeleton" /> : items.length === 0 ? <p className="empty-copy">No challenge dossiers have been released.</p> : <div className="dossier-list">{items.map((challenge,index) => <article key={challenge.id}><span className="dossier-file-number">FQ-{String(index+1).padStart(3,"0")}</span><div><small>{challenge.provider}</small><h2>{challenge.title}</h2><p>{challenge.description}</p><div className="dossier-facts"><span>Deadline · {formatDate(challenge.deadline)}</span>{challenge.dataset_id ? <span><Database aria-hidden="true" /> Evidence attached</span> : null}<span>{challenge.submission_status ?? "No official submission"}</span></div></div><Link className="button button-outline" href={`/challenges/${challenge.id}`}>Open dossier <ArrowRight aria-hidden="true" /></Link></article>)}</div>}
  </>;
}
