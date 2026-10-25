import Link from "next/link";
import { ArrowRight, FileCheck2, FileClock } from "lucide-react";
import { formatDate } from "@/components/competition/shared";
import type { RoundDetail, RoundSummary, SubmissionsResponse } from "@/types/api";

export function SubmissionTracker({ activeRound, detail, data, loading, error }: { activeRound?: RoundSummary; detail?: RoundDetail; data?: SubmissionsResponse; loading: boolean; error: string }) {
  const challengeIds = new Set(detail?.challenges.map((challenge) => challenge.id) ?? []);
  const draft = data?.drafts.find((item) => challengeIds.has(item.challenge_id));
  const submission = data?.submissions.find((item) => challengeIds.has(item.challenge_id));
  const challenge = detail?.challenges.find((item) => item.id === (submission?.challenge_id ?? draft?.challenge_id)) ?? detail?.challenges[0];

  return <section className="submission-tracker" aria-labelledby="submission-tracker-title">
    <header><div><p className="section-kicker">Official filing state</p><h2 id="submission-tracker-title">Submission Tracker</h2></div>{submission ? <FileCheck2 aria-hidden="true" /> : <FileClock aria-hidden="true" />}</header>
    {loading ? <div className="dashboard-tracker-loading" aria-busy="true">Reading the submission ledger…</div> : error ? <p role="alert" className="dashboard-empty">{error}</p> : activeRound && challenge ? <div className="submission-status">
      <span>Round {activeRound.sequence}</span>
      <h3>{challenge.title}</h3>
      {submission ? <><strong>Finalized · Version {submission.version}</strong><time>Submitted {formatDate(submission.submitted_at)}</time></> : draft ? <><strong>Draft · Revision {draft.revision}</strong><time>Last saved {formatDate(draft.updated_at)}</time></> : <><strong>No submission started</strong><p>Your team has not saved a draft for this challenge.</p></>}
      <Link href="/submissions">Open submission ledger <ArrowRight aria-hidden="true" /></Link>
    </div> : <p className="dashboard-empty">No active challenge is available for submission.</p>}
  </section>;
}
