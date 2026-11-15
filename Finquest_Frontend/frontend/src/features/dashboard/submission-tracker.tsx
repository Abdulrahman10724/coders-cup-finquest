"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, FileClock, Lock } from "lucide-react";
import { competitionApi } from "@/lib/api/client";
import type { RoundSummary, SubmissionDraft, SubmissionRecord } from "@/types/api";

type FilingState =
  | { kind: "draft"; item: SubmissionDraft }
  | { kind: "final"; item: SubmissionRecord }
  | { kind: "empty" };

export function SubmissionTracker({
  activeRound,
}: {
  activeRound?: RoundSummary;
}) {
  const [filing, setFiling] = useState<FilingState>({ kind: "empty" });

  useEffect(() => {
    if (!activeRound) return;
    let current = true;

    Promise.all([competitionApi.round(activeRound.id), competitionApi.submissions()])
      .then(([round, records]) => {
        if (!current) return;
        const challengeIds = new Set(round.challenges.map((challenge) => challenge.id));
        const final = records.submissions.find((item) => challengeIds.has(item.challenge_id));
        const draft = records.drafts.find((item) => challengeIds.has(item.challenge_id));
        setFiling(final ? { kind: "final", item: final } : draft ? { kind: "draft", item: draft } : { kind: "empty" });
      })
      .catch(() => {
        if (current) setFiling({ kind: "empty" });
      });

    return () => {
      current = false;
    };
  }, [activeRound]);

  const hasFiling = filing.kind !== "empty";

  return (
    <section className="desk-tracker-card" aria-labelledby="submission-tracker-title">
      <div className="desk-tracker-header">
        <div>
          <p className="desk-tracker-kicker">OFFICIAL FILING STATE</p>
          <h3 id="submission-tracker-title" className="desk-tracker-title">
            SUBMISSION TRACKER
          </h3>
        </div>
      </div>

      <div className="desk-tracker-content">
        {hasFiling
          ? <FileClock className="desk-tracker-lock-icon" aria-hidden="true" />
          : <Lock className="desk-tracker-lock-icon" aria-hidden="true" />}
        <p className="desk-tracker-msg">
          {filing.kind === "draft"
            ? `Draft · Revision ${filing.item.revision}`
            : filing.kind === "final"
              ? `Finalized · Version ${filing.item.version}`
              : activeRound
                ? "No submission has been started for the active challenge."
                : "No active challenge is available for submission."}
        </p>
      </div>

      <Link href="/submissions" className="desk-tracker-link">
        <span>OPEN SUBMISSION LEDGER</span>
        <ArrowRight size={13} style={{ display: "inline", marginLeft: "6px" }} aria-hidden="true" />
      </Link>
    </section>
  );
}
