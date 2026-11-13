"use client";

import type { ScoreSummary } from "./score-session";
import { formatPoints } from "./score-session";

export function Round3ScoreOverview({
  summary,
  loading,
  error,
}: {
  summary: ScoreSummary | null;
  loading?: boolean;
  error?: string;
}) {
  if (loading && !summary) {
    return <p className="r3-score-overview-status">Loading competition points…</p>;
  }
  if (error && !summary) {
    return <p className="r3-score-overview-status is-error">{error}</p>;
  }
  if (!summary) return null;

  const asset = summary.asset_liquidation;
  const borrower = summary.borrower_recovery;
  const round3 = summary.round_3;
  const comps = (asset.components ?? {}) as Record<string, { points?: string; note?: string; cash_raised?: string; loss?: string; annual_net_sacrificed?: string; operational_impact?: string }>;
  const endings = (borrower.breakdown?.endings ?? {}) as Record<string, number>;

  return (
    <section className="r3-score-overview" aria-label="Round 3 score overview">
      <header className="r3-score-overview-head">
        <h2>Competition points</h2>
        <p>
          Overall: <strong>{formatPoints(summary.overall_competition_points)}</strong>
          {!summary.overall_complete ? " · Round 3 incomplete" : ""}
        </p>
      </header>

      <div className="r3-score-overview-grid">
        <article>
          <h3>Prior rounds</h3>
          <ul>
            <li>
              Round 1: {formatPoints(summary.round_1.points)}
              {summary.round_1.is_placeholder ? " (placeholder)" : ""}
            </li>
            <li>
              Round 2: {formatPoints(summary.round_2.points)}
              {summary.round_2.is_placeholder ? " (placeholder)" : ""}
            </li>
          </ul>
        </article>

        <article>
          <h3>Asset Liquidation · {asset.complete ? `${formatPoints(asset.score)} / 100` : "incomplete"}</h3>
          <ul>
            <li>Cash raised: {comps.immediate_liquidity?.cash_raised ?? comps.metrics ? String((comps as { metrics?: { total_net_cash_raised?: string } }).metrics?.total_net_cash_raised ?? "—") : "—"} G</li>
            <li>Book-value loss: {comps.book_value_loss?.loss ?? "—"} G</li>
            <li>Future net sacrificed: {comps.future_net_contribution?.annual_net_sacrificed ?? "—"} G</li>
            <li>Operational impact: {comps.operational_importance?.operational_impact ?? "—"}</li>
            <li>Liquidity component: {comps.immediate_liquidity?.points ?? "—"} pts</li>
            <li>Book-loss component: {comps.book_value_loss?.points ?? "—"} pts</li>
            <li>Future-value component: {comps.future_net_contribution?.points ?? "—"} pts</li>
          </ul>
        </article>

        <article>
          <h3>
            Borrower Recovery ·{" "}
            {borrower.complete ? `${formatPoints(borrower.aggregate_score)} / 100` : "incomplete"}
          </h3>
          <ul>
            <li>
              Scored {borrower.scored_count} / {borrower.assigned_count} assigned
            </li>
            <li>Immediate cash: {String(borrower.breakdown.immediate_cash_collected ?? "—")} G</li>
            <li>Future committed: {String(borrower.breakdown.future_committed_recovery ?? "—")} G</li>
            <li>
              Endings · +{endings.positive ?? 0} / ~{endings.neutral ?? 0} / −{endings.negative ?? 0}
            </li>
          </ul>
          <ul className="r3-score-borrower-list">
            {borrower.individuals.map((row) => (
              <li key={row.borrower_id}>
                {row.name}: {row.final_score == null ? "—" : formatPoints(row.final_score)}
                {row.narrative_ending ? ` (${row.narrative_ending})` : ""}
              </li>
            ))}
          </ul>
        </article>

        <article>
          <h3>Round 3 · {round3.complete ? `${formatPoints(round3.round3_score)} / 100` : "incomplete"}</h3>
          <ul>
            <li>Asset weighted: {formatPoints(round3.asset_weighted_contribution, !round3.complete)}</li>
            <li>Borrower weighted: {formatPoints(round3.borrower_weighted_contribution, !round3.complete)}</li>
            <li>Config: {round3.scoring_config_version}</li>
          </ul>
        </article>
      </div>
    </section>
  );
}
