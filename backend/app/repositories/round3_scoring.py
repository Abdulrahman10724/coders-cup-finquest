"""Persistence for unified Round 3 scoring and competition placeholders.

Scores are calculated server-side. Participants never submit points or thresholds.
"""

from __future__ import annotations

from contextlib import contextmanager
from decimal import Decimal
from typing import Any
from uuid import UUID

import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.round3.liquidation_catalog import quantize
from app.round3.liquidation_rules import EvaluationMetrics, SaleSnapshot
from app.round3.scoring.asset_scoring import score_asset_liquidation
from app.round3.scoring.borrower_aggregation import BorrowerScoreRow, aggregate_borrower_scores
from app.round3.scoring.round3_aggregation import combine_round3
from app.round3.scoring.score_summary import PreviousRoundPoints, ScoreSummary, build_score_summary
from app.round3.scoring.scoring_config import DEFAULT_SCORING_CONFIG, ScoringConfig, config_from_row


def _missing_relation(exc: BaseException) -> bool:
    text = str(exc).lower()
    return "does not exist" in text and (
        "round3_scoring_config" in text
        or "round3_team_scores" in text
        or "competition_round_scores" in text
    )



def _episode_score_method(calculation) -> str:
    """Each settled episode keeps the score version it was settled under."""
    version = calculation.get("score_version") if isinstance(calculation, dict) else None
    if version == "r3-episode-recovery-v1":
        return "episode_recovery_vs_best_reachable_ratio_v1"
    return "episode_immediate_recovery_existing_weights"

class Round3ScoringRepository:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser | None = None):
        self.connection = connection
        self.user = user
        self._team_id: UUID | None = None

    def team_id(self) -> UUID:
        if self._team_id:
            return self._team_id
        if self.user is None:
            raise HTTPException(403, "An authenticated team member is required.")
        row = self.connection.execute(
            """select tm.team_id from public.team_members tm
               join public.teams t on t.id = tm.team_id
               where tm.user_id = %s and t.status = 'active'""",
            (self.user.id,),
        ).fetchone()
        if not row:
            raise HTTPException(403, "This account is not assigned to an active competition team.")
        self._team_id = row["team_id"]
        return self._team_id

    @contextmanager
    def transaction(self):
        with self.connection.transaction():
            yield

    def scoring_tables_ready(self) -> bool:
        row = self.connection.execute(
            """select to_regclass('public.round3_scoring_config') as config_table,
                      to_regclass('public.round3_team_scores') as scores_table,
                      to_regclass('public.competition_round_scores') as placeholders_table"""
        ).fetchone()
        return bool(row and row["config_table"] and row["scores_table"] and row["placeholders_table"])

    def active_config(self) -> ScoringConfig:
        if not self.scoring_tables_ready():
            return DEFAULT_SCORING_CONFIG
        try:
            row = self.connection.execute(
                """select * from public.round3_scoring_config
                   where is_active = true
                   order by updated_at desc
                   limit 1"""
            ).fetchone()
            return config_from_row(dict(row) if row else None)
        except psycopg.Error as exc:
            if _missing_relation(exc):
                return DEFAULT_SCORING_CONFIG
            raise

    def load_previous_round(self, team_id: UUID, round_number: int) -> PreviousRoundPoints | None:
        if not self.scoring_tables_ready():
            return None
        try:
            row = self.connection.execute(
                """select round_number, points, is_placeholder, source, notes
                   from public.competition_round_scores
                   where team_id = %s and round_number = %s""",
                (team_id, round_number),
            ).fetchone()
        except psycopg.Error as exc:
            if _missing_relation(exc):
                return None
            raise
        if row is None:
            try:
                fallback = self.connection.execute(
                    """select coalesce(sc.total_score, sc.automated_score) as pts
                       from public.scores sc
                       join public.rounds r on r.id = sc.round_id
                       where sc.team_id = %s and r.sequence = %s
                       limit 1""",
                    (team_id, round_number),
                ).fetchone()
                if fallback and fallback["pts"] is not None:
                    return PreviousRoundPoints(
                        round_number=round_number,
                        points=quantize(Decimal(str(fallback["pts"]))),
                        is_placeholder=False,
                        source="official_round_scores",
                        notes=None,
                    )
            except Exception:
                pass
            return None
        return PreviousRoundPoints(
            round_number=int(row["round_number"]),
            points=quantize(Decimal(row["points"])),
            is_placeholder=bool(row["is_placeholder"]),
            source=str(row["source"]),
            notes=row["notes"],
        )

    def load_asset_inputs(
        self, team_id: UUID
    ) -> tuple[EvaluationMetrics | None, list[SaleSnapshot], bool, Decimal | None, set[str]]:
        evaluation = self.connection.execute(
            """select * from public.round3_asset_liquidation_evaluations
               where team_id = %s
               order by updated_at desc
               limit 1""",
            (team_id,),
        ).fetchone()
        sales_rows = self.connection.execute(
            """select s.id, a.asset_key, s.book_value_snapshot, s.sale_price_snapshot, s.immediate_loss_snapshot,
                      s.annual_income_snapshot, s.annual_maintenance_snapshot, s.annual_net_contribution_snapshot,
                      s.operational_impact_snapshot, s.future_growth_rate_snapshot, s.idempotency_key
               from public.round3_asset_sales s
               join public.round3_liquidation_assets a on a.id = s.asset_id
               where s.team_id = %s
               order by s.sold_at""",
            (team_id,),
        ).fetchall()
        sales = [
            SaleSnapshot(
                sale_id=row["id"],
                asset_key=str(row["asset_key"]),
                book_value=quantize(Decimal(row["book_value_snapshot"])),
                net_selling_price=quantize(Decimal(row["sale_price_snapshot"])),
                immediate_loss=quantize(Decimal(row["immediate_loss_snapshot"])),
                annual_income=quantize(Decimal(row["annual_income_snapshot"])),
                annual_maintenance=quantize(Decimal(row["annual_maintenance_snapshot"])),
                annual_net_contribution=quantize(Decimal(row["annual_net_contribution_snapshot"])),
                operational_impact=int(row["operational_impact_snapshot"]),
                future_growth_rate=quantize(Decimal(row["future_growth_rate_snapshot"])),
                idempotency_key=row["idempotency_key"],
            )
            for row in sales_rows
        ]
        investigated = {
            str(row["asset_key"])
            for row in self.connection.execute(
                """select a.asset_key
                   from public.round3_team_asset_states st
                   join public.round3_liquidation_assets a on a.id = st.asset_id
                   where st.team_id = %s and st.is_investigated = true""",
                (team_id,),
            ).fetchall()
        }
        if evaluation is None:
            return None, sales, False, None, investigated
        gap = evaluation["remaining_liquidity_gap"]
        metrics = EvaluationMetrics(
            total_net_cash_raised=quantize(Decimal(evaluation["total_net_cash_raised"])),
            total_immediate_book_value_loss=quantize(Decimal(evaluation["total_immediate_book_value_loss"])),
            annual_income_sacrificed=quantize(Decimal(evaluation["annual_income_sacrificed"])),
            annual_maintenance_cost_saved=quantize(Decimal(evaluation["annual_maintenance_cost_saved"])),
            annual_net_contribution_sacrificed=quantize(
                Decimal(evaluation["annual_net_contribution_sacrificed"])
            ),
            horizon_years=int(evaluation["horizon_years"]),
            horizon_net_contribution_sacrificed=quantize(
                Decimal(evaluation["horizon_net_contribution_sacrificed"])
            ),
            operational_impact=quantize(Decimal(evaluation["operational_impact"])),
            assets_sold=int(evaluation["assets_sold"]),
            remaining_liquidity_gap=None if gap is None else quantize(Decimal(gap)),
        )
        target_row = self.connection.execute(
            """select c.liquidity_target
               from public.round3_game_sessions gs
               join public.round3_crisis_scenarios s on s.id = gs.scenario_id
               join public.competition_content_versions cv on cv.id = s.id
               join public.round3_liquidation_catalogs c on c.scenario_key = cv.content_key
               where gs.team_id = %s
               limit 1""",
            (team_id,),
        ).fetchone()
        target = None
        if target_row and target_row["liquidity_target"] is not None:
            target = quantize(Decimal(target_row["liquidity_target"]))
        return metrics, sales, bool(evaluation["is_complete"]), target, investigated

    def load_borrower_rows(self, team_id: UUID) -> list[BorrowerScoreRow]:
        rows = self.connection.execute(
            """select b.borrower_id, b.name, b.sort_order,
                      s.status, s.narrative_ending,
                      sc.final_score, sc.collected_cash, sc.committed_recovery, sc.breakdown
               from public.round3_borrower_assignments a
               join public.round3_borrowers b on b.borrower_id = a.borrower_id
               left join public.round3_borrower_sessions s
                 on s.team_id = a.team_id and s.borrower_id = a.borrower_id
               left join public.round3_borrower_scores sc on sc.session_id = s.id
               where a.team_id = %s
               order by b.sort_order""",
            (team_id,),
        ).fetchall()
        built = [
            BorrowerScoreRow(
                borrower_id=str(row["borrower_id"]),
                name=str(row["name"]),
                final_score=None if row["final_score"] is None else quantize(Decimal(row["final_score"])),
                narrative_ending=row["narrative_ending"],
                collected_cash=None
                if row["collected_cash"] is None
                else quantize(Decimal(row["collected_cash"])),
                committed_recovery=None
                if row["committed_recovery"] is None
                else quantize(Decimal(row["committed_recovery"])),
                status=row["status"] or "unopened",
                breakdown=row["breakdown"],
            )
            for row in rows
        ]
        return self._overlay_episode_scores(team_id, built)

    def _overlay_episode_scores(self, team_id: UUID, rows: list[BorrowerScoreRow]) -> list[BorrowerScoreRow]:
        """Prefer a settled episode's immediate recovery over the older offer-engine score."""
        try:
            episode_rows = self.connection.execute(
                """select borrower_id, compatibility_score, recovered_amount, current_state, calculation
                   from public.round3_episode_runs
                   where team_id = %s and current_state = 'SETTLED'""",
                (team_id,),
            ).fetchall()
        except Exception as exc:
            if _missing_relation(exc) or "round3_episode_runs" in str(exc).lower():
                return rows
            raise
        by_id = {str(item["borrower_id"]): item for item in episode_rows}
        if not by_id:
            return rows
        overlaid: list[BorrowerScoreRow] = []
        for row in rows:
            episode = by_id.get(row.borrower_id)
            if episode is None or episode["compatibility_score"] is None:
                overlaid.append(row)
                continue
            overlaid.append(BorrowerScoreRow(
                borrower_id=row.borrower_id,
                name=row.name,
                final_score=quantize(Decimal(episode["compatibility_score"])),
                narrative_ending=None,
                collected_cash=quantize(Decimal(episode["recovered_amount"] or 0)),
                committed_recovery=quantize(Decimal(0)),
                status="settled",
                breakdown={
                    "method": _episode_score_method(episode.get("calculation")),
                },
            ))
        return overlaid

    def compute_summary(self, team_id: UUID | None = None) -> ScoreSummary:
        tid = team_id or self.team_id()
        config = self.active_config()
        metrics, sales, asset_complete, target, investigated = self.load_asset_inputs(tid)
        asset = score_asset_liquidation(
            metrics,
            sales,
            complete=asset_complete,
            liquidity_target=target,
            config=config,
            investigated_asset_ids=investigated,
        )
        borrower_rows = self.load_borrower_rows(tid)
        borrower = aggregate_borrower_scores(borrower_rows)
        round3 = combine_round3(
            asset_score=asset.score if asset_complete else None,
            asset_complete=asset_complete and asset.complete,
            borrower_score=borrower.aggregate_score,
            borrower_complete=borrower.complete,
            config=config,
        )
        # When incomplete, still expose provisional asset score for organizers/UI.
        if not asset_complete:
            round3 = combine_round3(
                asset_score=None,
                asset_complete=False,
                borrower_score=borrower.aggregate_score,
                borrower_complete=borrower.complete,
                config=config,
            )
        return build_score_summary(
            round1=self.load_previous_round(tid, 1),
            round2=self.load_previous_round(tid, 2),
            asset=asset,
            borrower=borrower,
            round3=round3,
        )

    def persist_summary(self, team_id: UUID, summary: ScoreSummary) -> None:
        """Upsert calculated scores. Idempotent; never accepts client-supplied scores."""
        if not self.scoring_tables_ready():
            return
        round3 = summary.round3
        try:
            self._persist_summary_row(team_id, summary, round3)
        except psycopg.Error as exc:
            if _missing_relation(exc):
                return
            raise

    def _persist_summary_row(self, team_id: UUID, summary: ScoreSummary, round3) -> None:
        self.connection.execute(
            """insert into public.round3_team_scores (
                 team_id, asset_score, borrower_aggregate_score,
                 asset_weighted_contribution, borrower_weighted_contribution, round3_score,
                 asset_complete, borrower_complete, round3_complete,
                 scoring_config_version, asset_breakdown, borrower_breakdown, round3_breakdown,
                 finalized_at, updated_at
               ) values (
                 %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                 case when %s then now() else null end, now()
               )
               on conflict (team_id) do update set
                 asset_score = excluded.asset_score,
                 borrower_aggregate_score = excluded.borrower_aggregate_score,
                 asset_weighted_contribution = excluded.asset_weighted_contribution,
                 borrower_weighted_contribution = excluded.borrower_weighted_contribution,
                 round3_score = excluded.round3_score,
                 asset_complete = excluded.asset_complete,
                 borrower_complete = excluded.borrower_complete,
                 round3_complete = excluded.round3_complete,
                 scoring_config_version = excluded.scoring_config_version,
                 asset_breakdown = excluded.asset_breakdown,
                 borrower_breakdown = excluded.borrower_breakdown,
                 round3_breakdown = excluded.round3_breakdown,
                 finalized_at = case
                   when public.round3_team_scores.round3_complete then public.round3_team_scores.finalized_at
                   when excluded.round3_complete then now()
                   else null
                 end,
                 updated_at = now()""",
            (
                team_id,
                round3.asset_score,
                round3.borrower_score,
                round3.asset_weighted,
                round3.borrower_weighted,
                round3.round3_score,
                summary.asset.complete,
                summary.borrower.complete,
                round3.complete,
                round3.config_version,
                Jsonb(summary.asset.components),
                Jsonb(summary.borrower.breakdown),
                Jsonb(round3.breakdown),
                round3.complete,
            ),
        )
        if round3.round3_score is not None:
            r3_round = self.connection.execute(
                "select id from public.rounds where sequence = 3 limit 1"
            ).fetchone()
            if r3_round:
                self.connection.execute(
                    """insert into public.scores(team_id, round_id, automated_score, updated_at)
                       values (%s, %s, %s, now())
                       on conflict (team_id, round_id) do update set
                         automated_score = excluded.automated_score,
                         updated_at = now()""",
                    (team_id, r3_round["id"], round3.round3_score),
                )

    def refresh_and_persist(self, team_id: UUID | None = None) -> ScoreSummary:
        tid = team_id or self.team_id()
        summary = self.compute_summary(tid)
        try:
            self.persist_summary(tid, summary)
        except psycopg.Error as exc:
            if not _missing_relation(exc):
                raise
        return summary

    def upsert_placeholder(
        self,
        team_id: UUID,
        round_number: int,
        points: Decimal,
        *,
        source: str = "organizer_placeholder",
        notes: str | None = None,
        is_placeholder: bool = True,
    ) -> PreviousRoundPoints:
        if round_number not in (1, 2):
            raise HTTPException(422, "Only Round 1 and Round 2 placeholders are managed here.")
        if points < 0:
            raise HTTPException(422, "Placeholder points cannot be negative.")
        self.connection.execute(
            """insert into public.competition_round_scores (
                 team_id, round_number, points, is_placeholder, source, notes, updated_at
               ) values (%s, %s, %s, %s, %s, %s, now())
               on conflict (team_id, round_number) do update set
                 points = excluded.points,
                 is_placeholder = excluded.is_placeholder,
                 source = excluded.source,
                 notes = excluded.notes,
                 updated_at = now()
               where public.competition_round_scores.round_number in (1, 2)""",
            (team_id, round_number, quantize(points), is_placeholder, source, notes),
        )
        loaded = self.load_previous_round(team_id, round_number)
        assert loaded is not None
        return loaded

    def update_config(self, payload: dict[str, Any]) -> ScoringConfig:
        """Replace the active config. Validates weight sums via DB checks + Python."""
        current = self.connection.execute(
            "select * from public.round3_scoring_config where is_active = true limit 1"
        ).fetchone()
        if current is None:
            raise HTTPException(404, "No active Round 3 scoring configuration exists.")
        asset_weights = payload.get("asset_weights", current["asset_weights"])
        asset_thresholds = payload.get("asset_thresholds", current["asset_thresholds"])
        borrower_adequacy = payload.get(
            "borrower_adequacy_thresholds", current["borrower_adequacy_thresholds"]
        )
        round3_weights = payload.get("round3_weights", current["round3_weights"])
        version = str(payload.get("version") or current["version"])
        notes = str(payload.get("notes") or current["notes"])
        # Validate via Python before write.
        config_from_row(
            {
                "version": version,
                "asset_weights": asset_weights,
                "asset_thresholds": asset_thresholds,
                "borrower_adequacy_thresholds": borrower_adequacy,
                "round3_weights": round3_weights,
                "notes": notes,
            }
        )
        self.connection.execute(
            """update public.round3_scoring_config
               set version = %s,
                   asset_weights = %s,
                   asset_thresholds = %s,
                   borrower_adequacy_thresholds = %s,
                   round3_weights = %s,
                   notes = %s,
                   updated_at = now()
               where config_key = %s""",
            (
                version,
                Jsonb(asset_weights),
                Jsonb(asset_thresholds),
                Jsonb(borrower_adequacy),
                Jsonb(round3_weights),
                notes,
                current["config_key"],
            ),
        )
        return self.active_config()

    def list_team_summaries(self) -> list[dict[str, Any]]:
        teams = self.connection.execute(
            """select id, name from public.teams where status = 'active' order by name"""
        ).fetchall()
        results = []
        for team in teams:
            summary = self.compute_summary(team["id"])
            payload = summary.payload()
            payload["team_id"] = str(team["id"])
            payload["team_name"] = team["name"]
            results.append(payload)
        return results
