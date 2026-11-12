import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import type { RoundSummary } from "@/types/api";

export function SubmissionTracker({
  activeRound,
}: {
  activeRound?: RoundSummary;
}) {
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
        <Lock className="desk-tracker-lock-icon" aria-hidden="true" />
        <p className="desk-tracker-msg">
          {activeRound
            ? "No active challenge is available for submission."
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
