"use client";

import { useEffect, useState } from "react";
import { Clock3, ShieldCheck } from "lucide-react";
import { useCompetition } from "@/features/competition/competition-provider";
import { competitionApi } from "@/lib/api/client";
import type { RoundDetail, SubmissionsResponse } from "@/types/api";
import { OfficialCountdown } from "./official-countdown";
import { VaultMission } from "./vault-mission";
import { OwlDispatch } from "./owl-dispatch";
import { SubmissionTracker } from "./submission-tracker";
import { IntelligenceBulletin } from "./intelligence-bulletin";

export function DashboardOverview() {
  const { me, activeRound, rounds, messages, refreshMessages } = useCompetition();
  const [submissions, setSubmissions] = useState<SubmissionsResponse>();
  const [detail, setDetail] = useState<RoundDetail>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const activeRoundId = activeRound?.id;

  useEffect(() => {
    let current = true;
    const roundRequest = activeRoundId ? competitionApi.round(activeRoundId) : Promise.resolve(undefined);
    Promise.all([competitionApi.submissions(), roundRequest])
      .then(([submissionData, roundDetail]) => {
        if (!current) return;
        setSubmissions(submissionData);
        setDetail(roundDetail);
      })
      .catch((reason) => { if (current) setError(reason instanceof Error ? reason.message : "Submission state is unavailable."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [activeRoundId]);

  const latestMessage = messages[0];
  return <div className="dashboard-overview">
    <header className="dashboard-title"><div><ShieldCheck aria-hidden="true" /><div><p className="section-kicker">Gringotts Special Investigations</p><h1>Investigation Desk</h1></div></div><p>Authoritative competition status from the Gringotts ledger.</p></header>

    <section className="investigator-identity" aria-labelledby="identity-title">
      <div><span id="identity-title">Investigator unit</span><strong>{me.team.name}</strong></div>
      <div><Clock3 aria-hidden="true" /><span>Official competition countdown</span><strong><OfficialCountdown end={activeRound?.ends_at} serverTime={me.server_time} /></strong></div>
    </section>

    <VaultMission activeRound={activeRound} rounds={rounds} />

    <div className="dashboard-record-grid">
      <OwlDispatch message={latestMessage} refresh={refreshMessages} />
      <SubmissionTracker activeRound={activeRound} detail={detail} data={submissions} loading={loading} error={error} />
    </div>

    <IntelligenceBulletin message={latestMessage} />
  </div>;
}
