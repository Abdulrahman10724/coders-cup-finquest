"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Database, ScrollText } from "lucide-react";
import { competitionApi } from "@/lib/api/client";
import type { Challenge } from "@/types/api";
import { InlineError, PageHeading, formatDate } from "@/components/competition/shared";
import { SubmissionWorkbench } from "@/features/submissions/submission-workbench";

export default function ChallengePage({params}:{params:Promise<{id:string}>}){
  const {id}=use(params);const [challenge,setChallenge]=useState<Challenge>();const [error,setError]=useState("");
  useEffect(()=>{competitionApi.challenge(id).then(setChallenge).catch(reason=>setError(reason instanceof Error?reason.message:"Dossier unavailable."));},[id]);
  if(error)return <InlineError message={error}/>;if(!challenge)return <div className="content-skeleton"/>;
  return <><Link href="/challenges" className="back-link"><ArrowLeft/> Challenge dossiers</Link><PageHeading title={challenge.title} description={challenge.description}/>
    <article className="mission-briefing"><div className="briefing-header"><ScrollText aria-hidden="true"/><span>Issued by<strong>{challenge.provider}</strong></span><time>Due {formatDate(challenge.deadline)}</time></div><div className="briefing-copy"><p className="section-kicker">Narrative briefing</p><p>{challenge.briefing}</p></div><div className="briefing-columns"><section><h2>Expected deliverables</h2><ul>{challenge.deliverables.map(item=><li key={item}><CheckCircle2 aria-hidden="true"/>{item}</li>)}</ul></section><section><h2>Evaluation criteria</h2><ul>{challenge.evaluation_criteria.map(item=><li key={item}><CheckCircle2 aria-hidden="true"/>{item}</li>)}</ul></section></div>{challenge.dataset_id?<Link className="dataset-ribbon" href={`/datasets?dataset=${challenge.dataset_id}`}><Database aria-hidden="true"/><span>Evidence package available<strong>Open the authorized dataset</strong></span></Link>:null}</article>
    <SubmissionWorkbench challenge={challenge}/></>;
}
