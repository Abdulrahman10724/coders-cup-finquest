"""PostgreSQL adapter for asset liquidation.

Writes run inside the service transaction. Sale rows, the shared Round 3 cash
balance, the action receipt, and the ledger entry commit or roll back together.
"""

from contextlib import contextmanager
from uuid import UUID, uuid4

import psycopg
from fastapi import HTTPException
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.round3.asset_liquidation import (
    CatalogRules,
    LiquidationView,
    SaleWrite,
    ScenarioContext,
    StoredEvaluation,
    TeamAssetState,
)
from app.round3.liquidation_catalog import CatalogAsset, catalog_by_id, money, pct, quantize
from app.round3.liquidation_rules import EvaluationMetrics, SaleSnapshot, SessionLiquidity


class PostgresLiquidationStore:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser):
        self.connection = connection
        self.user = user
        self._team_id: UUID | None = None

    def team_id(self) -> UUID:
        if self._team_id:
            return self._team_id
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

    def lock_team(self, team_id: UUID) -> None:
        self.connection.execute(
            "select pg_advisory_xact_lock(hashtextextended(%s, 0))",
            # Same key as borrower recovery so the two desks cannot credit one balance at once.
            (f"round3-liquidity:{team_id}",),
        )

    def released_scenario(self) -> ScenarioContext:
        row = self.connection.execute(
            """select s.id, s.round_id, cv.content_key
               from public.round3_crisis_scenarios s
               join public.competition_content_versions cv on cv.id = s.id
               join public.rounds r on r.id = s.round_id
               left join public.round_runtime_controls rc on rc.round_id = r.id
               where cv.state = 'published' and cv.published_at <= now()
                 and r.status = 'open' and coalesce(rc.state, 'open') = 'open'
                 and (r.starts_at is null or r.starts_at <= now())
                 and (r.ends_at is null or r.ends_at > now())
               order by cv.published_at desc
               limit 1"""
        ).fetchone()
        if not row:
            raise HTTPException(403, "Round 3 crisis scenario has not been released.")
        return ScenarioContext(scenario_id=row["id"], scenario_key=row["content_key"], round_id=row["round_id"])

    def load(self, scenario: ScenarioContext, *, lock_session: bool) -> LiquidationView:
        rules_row = self.connection.execute(
            """select status, liquidity_target, evaluation_horizon_years, investigation_limit,
                      max_sales, min_sales_for_completion
               from public.round3_liquidation_catalogs where scenario_key = %s""",
            (scenario.scenario_key,),
        ).fetchone()
        if not rules_row:
            raise HTTPException(404, "Asset liquidation has not been published for this scenario.")
        rules = CatalogRules(
            status=rules_row["status"],
            liquidity_target=None if rules_row["liquidity_target"] is None else quantize(rules_row["liquidity_target"]),
            evaluation_horizon_years=rules_row["evaluation_horizon_years"],
            investigation_limit=rules_row["investigation_limit"],
            max_sales=rules_row["max_sales"],
            min_sales_for_completion=rules_row["min_sales_for_completion"],
        )
        # Base columns are enough for identity; authored Python catalog is the figure source
        # of truth once asset_key matches (migration replaces keys + stored proceeds).
        asset_rows = self.connection.execute(
            """select asset_key, name, category, description, book_value, net_selling_price,
                      annual_income, annual_maintenance, operational_dependency, operational_impact,
                      operational_importance, sale_consequences, obligations, expected_direction,
                      market_conditions, future_growth_rate, market_uncertainty, active, sort_order
               from public.round3_liquidation_assets
               where scenario_key = %s
               order by sort_order, asset_key""",
            (scenario.scenario_key,),
        ).fetchall()
        authored = catalog_by_id()
        assets = tuple(
            authored[row["asset_key"]] if row["asset_key"] in authored else self._asset(dict(row))
            for row in asset_rows
        )
        team_id = self.team_id()
        state_rows = self.connection.execute(
            """select a.asset_key, st.is_investigated, st.sale_status
               from public.round3_team_asset_states st
               join public.round3_liquidation_assets a on a.id = st.asset_id
               where st.team_id = %s and a.scenario_key = %s""",
            (team_id, scenario.scenario_key),
        ).fetchall()
        states = {
            row["asset_key"]: TeamAssetState(is_investigated=row["is_investigated"], sale_status=row["sale_status"])
            for row in state_rows
        }
        sale_rows = self.connection.execute(
            """select s.id, a.asset_key, s.book_value_snapshot, s.sale_price_snapshot,
                      s.immediate_loss_snapshot, s.annual_income_snapshot, s.annual_maintenance_snapshot,
                      s.annual_net_contribution_snapshot, s.operational_impact_snapshot,
                      s.future_growth_rate_snapshot, s.idempotency_key
               from public.round3_asset_sales s
               join public.round3_liquidation_assets a on a.id = s.asset_id
               where s.team_id = %s and a.scenario_key = %s
               order by s.sold_at, s.id""",
            (team_id, scenario.scenario_key),
        ).fetchall()
        sales = tuple(
            SaleSnapshot(
                sale_id=row["id"],
                asset_key=row["asset_key"],
                book_value=quantize(row["book_value_snapshot"]),
                net_selling_price=quantize(row["sale_price_snapshot"]),
                immediate_loss=quantize(row["immediate_loss_snapshot"]),
                annual_income=quantize(row["annual_income_snapshot"]),
                annual_maintenance=quantize(row["annual_maintenance_snapshot"]),
                annual_net_contribution=quantize(row["annual_net_contribution_snapshot"]),
                operational_impact=int(row["operational_impact_snapshot"]),
                future_growth_rate=quantize(row["future_growth_rate_snapshot"]),
                idempotency_key=row["idempotency_key"],
            )
            for row in sale_rows
        )
        lock = " for update of sess, st" if lock_session else ""
        session_row = self.connection.execute(
            f"""select sess.id as session_id, sess.state_revision, sess.turn_status,
                       st.unrestricted_cash, st.unallocated_round2_reserve,
                       st.committed_liquidity, st.realized_losses
                from public.round3_game_sessions sess
                join public.round3_financial_states st on st.session_id = sess.id
                where sess.team_id = %s and sess.scenario_id = %s{lock}""",
            (team_id, scenario.scenario_id),
        ).fetchone()
        session = None
        if session_row:
            session = SessionLiquidity(
                session_id=session_row["session_id"],
                state_revision=session_row["state_revision"],
                turn_status=session_row["turn_status"],
                unrestricted_cash=quantize(session_row["unrestricted_cash"]),
                unallocated_round2_reserve=quantize(session_row["unallocated_round2_reserve"]),
                committed_liquidity=quantize(session_row["committed_liquidity"]),
                realized_losses=quantize(session_row["realized_losses"]),
            )
        evaluation_row = self.connection.execute(
            """select is_complete from public.round3_asset_liquidation_evaluations
               where team_id = %s and scenario_id = %s""",
            (team_id, scenario.scenario_id),
        ).fetchone()
        evaluation = None if evaluation_row is None else StoredEvaluation(is_complete=evaluation_row["is_complete"])
        return LiquidationView(
            assets=assets,
            rules=rules,
            states=states,
            sales=sales,
            session=session,
            evaluation=evaluation,
            scenario=scenario,
        )

    def mark_investigated(self, team_id: UUID, scenario_key: str, asset_key: str) -> None:
        row = self.connection.execute(
            """insert into public.round3_team_asset_states
                 (team_id, asset_id, is_investigated, investigated_at, sale_status)
               select %s, a.id, true, now(), 'available'
               from public.round3_liquidation_assets a
               where a.scenario_key = %s and a.asset_key = %s
               on conflict (team_id, asset_id) do update
                 set is_investigated = true,
                     investigated_at = coalesce(public.round3_team_asset_states.investigated_at, now()),
                     updated_at = now()
               returning asset_id""",
            (team_id, scenario_key, asset_key),
        ).fetchone()
        if not row:
            raise HTTPException(404, "This asset is not available for liquidation.")

    def persist_sale(self, sale: SaleWrite) -> None:
        receipt_id = uuid4()
        snapshot = sale.snapshot
        plan = [{"kind": "asset_liquidation_sale", "asset_key": snapshot.asset_key}]
        metadata = {
            "team_id": str(sale.team_id),
            "round_id": str(sale.round_id),
            "scenario_id": str(sale.scenario_id),
            "transaction_type": "asset_liquidation",
            "asset_id": snapshot.asset_key,
            "sale_id": str(snapshot.sale_id),
            "book_value": format(snapshot.book_value, "f"),
            "net_selling_price": format(snapshot.net_selling_price, "f"),
            "immediate_loss": format(snapshot.immediate_loss, "f"),
        }
        try:
            self.connection.execute(
                """insert into public.round3_action_receipts(
                     id, session_id, team_id, idempotency_key, expected_revision, resulting_revision,
                     action_plan, before_state, after_state, actor_user_id)
                   values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (
                    receipt_id, sale.session_id, sale.team_id, snapshot.idempotency_key,
                    sale.expected_revision, sale.expected_revision + 1,
                    Jsonb(plan), Jsonb(sale.before_liquidity), Jsonb(sale.after_liquidity), self.user.id,
                ),
            )
            inserted = self.connection.execute(
                """insert into public.round3_asset_sales(
                     id, team_id, asset_id, session_id, receipt_id,
                     book_value_snapshot, sale_price_snapshot, immediate_loss_snapshot,
                     annual_income_snapshot, annual_maintenance_snapshot, annual_net_contribution_snapshot,
                     operational_impact_snapshot, future_growth_rate_snapshot, idempotency_key)
                   select %s, %s, a.id, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s
                   from public.round3_liquidation_assets a
                   where a.scenario_key = %s and a.asset_key = %s
                   returning id""",
                (
                    snapshot.sale_id, sale.team_id, sale.session_id, receipt_id,
                    snapshot.book_value, snapshot.net_selling_price, snapshot.immediate_loss,
                    snapshot.annual_income, snapshot.annual_maintenance, snapshot.annual_net_contribution,
                    snapshot.operational_impact, snapshot.future_growth_rate, snapshot.idempotency_key,
                    sale.scenario_key, snapshot.asset_key,
                ),
            ).fetchone()
            if not inserted:
                raise HTTPException(404, "This asset is not available for liquidation.")
            state = self.connection.execute(
                """insert into public.round3_team_asset_states
                     (team_id, asset_id, is_investigated, sale_status, sold_at)
                   select %s, a.id, false, 'sold', now()
                   from public.round3_liquidation_assets a
                   where a.scenario_key = %s and a.asset_key = %s
                   on conflict (team_id, asset_id) do update
                     set sale_status = 'sold',
                         sold_at = coalesce(public.round3_team_asset_states.sold_at, now()),
                         updated_at = now()
                   where public.round3_team_asset_states.sale_status = 'available'
                   returning asset_id""",
                (sale.team_id, sale.scenario_key, snapshot.asset_key),
            ).fetchone()
            if not state:
                raise HTTPException(422, "This asset has already been sold.")
            self.connection.execute(
                """update public.round3_financial_states
                   set unrestricted_cash = unrestricted_cash + %s,
                       realized_losses = realized_losses + %s,
                       updated_at = now()
                   where session_id = %s""",
                (sale.proceeds, sale.realized_loss_posted, sale.session_id),
            )
            revised = self.connection.execute(
                """update public.round3_game_sessions
                   set state_revision = state_revision + 1, updated_at = now()
                   where id = %s and team_id = %s and state_revision = %s""",
                (sale.session_id, sale.team_id, sale.expected_revision),
            )
            if revised.rowcount != 1:
                raise HTTPException(409, "State has changed; refresh before selling.")
            self.connection.execute(
                """insert into public.round3_financial_ledger_entries(
                     session_id, receipt_id, action_index, entry_type, resource_key, amount, direction, metadata)
                   values (%s,%s,0,'asset_liquidation',%s,%s,'credit',%s)""",
                (sale.session_id, receipt_id, snapshot.asset_key, sale.proceeds, Jsonb(metadata)),
            )
            self.connection.execute(
                """insert into public.audit_logs(actor_user_id, action, resource_type, resource_id, metadata)
                   values (%s, 'round3_asset_liquidated', 'round3_asset_sale', %s, %s)""",
                (self.user.id, snapshot.sale_id, Jsonb(metadata)),
            )
        except UniqueViolation as exc:
            raise HTTPException(409, "Idempotency key was already used for a different request.") from exc

    def persist_evaluation(self, view: LiquidationView, metrics: EvaluationMetrics, *, complete: bool) -> None:
        if view.session is None:
            raise HTTPException(404, "Round 3 session has not been initialized.")
        self.connection.execute(
            """insert into public.round3_asset_liquidation_evaluations(
                 team_id, scenario_id, session_id, total_net_cash_raised, total_immediate_book_value_loss,
                 annual_income_sacrificed, annual_maintenance_cost_saved, annual_net_contribution_sacrificed,
                 horizon_years, horizon_net_contribution_sacrificed, operational_impact, assets_sold,
                 remaining_liquidity_gap, is_complete, completed_at)
               values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s, case when %s then now() else null end)
               on conflict (team_id, scenario_id) do update set
                 session_id = excluded.session_id,
                 total_net_cash_raised = excluded.total_net_cash_raised,
                 total_immediate_book_value_loss = excluded.total_immediate_book_value_loss,
                 annual_income_sacrificed = excluded.annual_income_sacrificed,
                 annual_maintenance_cost_saved = excluded.annual_maintenance_cost_saved,
                 annual_net_contribution_sacrificed = excluded.annual_net_contribution_sacrificed,
                 horizon_years = excluded.horizon_years,
                 horizon_net_contribution_sacrificed = excluded.horizon_net_contribution_sacrificed,
                 operational_impact = excluded.operational_impact,
                 assets_sold = excluded.assets_sold,
                 remaining_liquidity_gap = excluded.remaining_liquidity_gap,
                 is_complete = public.round3_asset_liquidation_evaluations.is_complete or excluded.is_complete,
                 completed_at = coalesce(public.round3_asset_liquidation_evaluations.completed_at, excluded.completed_at),
                 updated_at = now()""",
            (
                self.team_id(), view.scenario.scenario_id, view.session.session_id,
                metrics.total_net_cash_raised, metrics.total_immediate_book_value_loss,
                metrics.annual_income_sacrificed, metrics.annual_maintenance_cost_saved,
                metrics.annual_net_contribution_sacrificed, metrics.horizon_years,
                metrics.horizon_net_contribution_sacrificed, metrics.operational_impact, metrics.assets_sold,
                metrics.remaining_liquidity_gap, complete, complete,
            ),
        )

    @staticmethod
    def _asset(row: dict) -> CatalogAsset:
        ownership = row.get("ownership_pct")
        buyer_offer = row.get("buyer_offer")
        disposal = row.get("disposal_deduction")
        facility_rev = row.get("annual_facility_revenue")
        facility_exp = row.get("annual_facility_expenses")
        # Prefer authored facility figures; fall back to stored income/maintenance as facility totals.
        if ownership is None:
            ownership = money("1")
        else:
            ownership = pct(ownership)
        if buyer_offer is None:
            # Legacy rows stored net proceeds directly.
            buyer_offer = quantize(row["net_selling_price"])
            disposal = money("0")
        else:
            buyer_offer = quantize(buyer_offer)
            disposal = money("0") if disposal is None else quantize(disposal)
        if facility_rev is None:
            facility_rev = quantize(row["annual_income"])
            facility_exp = quantize(row["annual_maintenance"])
            if ownership > 0:
                facility_rev = quantize(facility_rev / ownership)
                facility_exp = quantize(facility_exp / ownership)
        else:
            facility_rev = quantize(facility_rev)
            facility_exp = money("0") if facility_exp is None else quantize(facility_exp)
        prefers = row.get("hint_prefers_sell")
        return CatalogAsset(
            asset_id=row["asset_key"],
            name=row["name"],
            category=row["category"],
            description=row["description"],
            acquired_year=int(row["acquired_year"] or 1900),
            ownership_pct=ownership,
            co_owner_name=row.get("co_owner_name"),
            co_owner_pct=pct(row["co_owner_pct"] or 0),
            co_owner_role=row.get("co_owner_role"),
            book_value=quantize(row["book_value"]),
            buyer_offer=buyer_offer,
            annual_facility_revenue=facility_rev,
            annual_facility_expenses=facility_exp,
            disposal_deduction=disposal,
            confidential_hint=row.get("confidential_hint") or "",
            strategic_twist=row.get("strategic_twist") or "",
            operational_dependency=int(row["operational_dependency"]),
            operational_impact=int(row["operational_impact"]),
            operational_importance=row["operational_importance"],
            consequences_of_selling=row["sale_consequences"],
            obligations=row["obligations"],
            expected_direction=row["expected_direction"],
            market_conditions=row["market_conditions"],
            future_growth_rate=quantize(row["future_growth_rate"]),
            market_uncertainty=row["market_uncertainty"],
            hint_prefers_sell=None if prefers is None else bool(prefers),
            relationship_tag=row.get("relationship_tag"),
            active=row["active"],
            sort_order=row["sort_order"],
        )
