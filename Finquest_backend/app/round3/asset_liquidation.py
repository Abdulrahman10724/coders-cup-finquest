"""Asset-liquidation service. One code path for preview, investigation, sale, and evaluation."""

from contextlib import AbstractContextManager
from dataclasses import dataclass
from decimal import Decimal
from typing import Protocol
from uuid import UUID, uuid4

from fastapi import HTTPException

from app.round3.liquidation_catalog import CatalogAsset
from app.round3.liquidation_rules import (
    HIDDEN_FIELDS,
    EvaluationMetrics,
    SaleSnapshot,
    SessionLiquidity,
    evaluate,
    investigation_report,
    metrics_payload,
    public_card,
    sale_preview,
    text_money,
)


@dataclass(frozen=True)
class ScenarioContext:
    scenario_id: UUID
    scenario_key: str
    round_id: UUID


@dataclass(frozen=True)
class CatalogRules:
    status: str
    liquidity_target: Decimal | None
    evaluation_horizon_years: int
    investigation_limit: int
    max_sales: int
    min_sales_for_completion: int


@dataclass(frozen=True)
class TeamAssetState:
    is_investigated: bool
    sale_status: str


@dataclass(frozen=True)
class StoredEvaluation:
    is_complete: bool


@dataclass(frozen=True)
class LiquidationView:
    assets: tuple[CatalogAsset, ...]
    rules: CatalogRules
    states: dict[str, TeamAssetState]
    sales: tuple[SaleSnapshot, ...]
    session: SessionLiquidity | None
    evaluation: StoredEvaluation | None
    scenario: ScenarioContext


@dataclass(frozen=True)
class SaleWrite:
    snapshot: SaleSnapshot
    proceeds: Decimal
    realized_loss_posted: Decimal
    session_id: UUID
    scenario_id: UUID
    scenario_key: str
    round_id: UUID
    team_id: UUID
    expected_revision: int
    before_liquidity: dict
    after_liquidity: dict


class LiquidationStore(Protocol):
    def team_id(self) -> UUID: ...
    def transaction(self) -> AbstractContextManager[None]: ...
    def lock_team(self, team_id: UUID) -> None: ...
    def released_scenario(self) -> ScenarioContext: ...
    def load(self, scenario: ScenarioContext, *, lock_session: bool) -> LiquidationView: ...
    def mark_investigated(self, team_id: UUID, scenario_key: str, asset_key: str) -> None: ...
    def persist_sale(self, sale: SaleWrite) -> None: ...
    def persist_evaluation(self, view: LiquidationView, metrics: EvaluationMetrics, *, complete: bool) -> None: ...


class LiquidationService:
    def __init__(self, store: LiquidationStore):
        self.store = store

    def list_assets(self) -> dict:
        with self.store.transaction():
            view = self._read()
            return self._marketplace(view)

    def asset_detail(self, asset_id: str) -> dict:
        with self.store.transaction():
            view = self._read()
            asset = self._visible_asset(view, asset_id)
            return self._detail(view, asset)

    def investigate(self, asset_id: str) -> dict:
        with self.store.transaction():
            view = self._locked()
            asset = self._known_asset(view, asset_id)
            if not asset.active:
                raise HTTPException(422, "This asset is not available for liquidation.")
            state = view.states.get(asset.asset_id)
            already = state is not None and state.is_investigated
            if not already and self._investigated_count(view) >= view.rules.investigation_limit:
                raise HTTPException(422, "Investigation credits are exhausted.")
            if not already:
                self.store.mark_investigated(self.store.team_id(), view.scenario.scenario_key, asset.asset_id)
            remaining = view.rules.investigation_limit - self._investigated_count(view) - (0 if already else 1)
            return {
                "asset_id": asset.asset_id,
                "credit_consumed": not already,
                "investigation_credits_remaining": remaining,
                "report": investigation_report(asset),
            }

    def preview(self, asset_id: str) -> dict:
        with self.store.transaction():
            view = self._locked()
            asset = self._sellable(view, asset_id)
            self._ensure_sale_allowed(view, asset)
            return sale_preview(asset)

    def sell(self, asset_id: str, idempotency_key: UUID) -> dict:
        with self.store.transaction():
            view = self._locked(lock_session=True)
            existing = next((sale for sale in view.sales if sale.idempotency_key == idempotency_key), None)
            if existing:
                if existing.asset_key != asset_id:
                    raise HTTPException(409, "Idempotency key was already used for a different request.")
                return self._sale_payload(existing, view, replay=True)
            asset = self._sellable(view, asset_id)
            self._ensure_sale_allowed(view, asset)
            session = view.session
            assert session is not None
            before = session.available()
            proceeds = asset.net_selling_price
            immediate_loss = asset.immediate_loss
            snapshot = SaleSnapshot(
                sale_id=uuid4(),
                asset_key=asset.asset_id,
                book_value=asset.book_value,
                net_selling_price=proceeds,
                immediate_loss=immediate_loss,
                annual_income=asset.annual_income,
                annual_maintenance=asset.annual_maintenance,
                annual_net_contribution=asset.annual_net_contribution,
                operational_impact=asset.operational_impact,
                future_growth_rate=asset.future_growth_rate,
                idempotency_key=idempotency_key,
            )
            after = before + proceeds
            quote = {
                "unrestricted_cash": text_money(session.unrestricted_cash),
                "unallocated_round2_reserve": text_money(session.unallocated_round2_reserve),
                "committed_liquidity": text_money(session.committed_liquidity),
                "available_liquidity": text_money(before),
            }
            posted_loss = immediate_loss if immediate_loss > 0 else Decimal("0.0000")
            self.store.persist_sale(
                SaleWrite(
                    snapshot=snapshot,
                    proceeds=proceeds,
                    realized_loss_posted=posted_loss,
                    session_id=session.session_id,
                    scenario_id=view.scenario.scenario_id,
                    scenario_key=view.scenario.scenario_key,
                    round_id=view.scenario.round_id,
                    team_id=self.store.team_id(),
                    expected_revision=session.state_revision,
                    before_liquidity=quote,
                    after_liquidity={
                        **quote,
                        "unrestricted_cash": text_money(session.unrestricted_cash + proceeds),
                        "available_liquidity": text_money(after),
                    },
                )
            )
            metrics = evaluate((*view.sales, snapshot), after, view.rules.liquidity_target, view.rules.evaluation_horizon_years)
            self.store.persist_evaluation(view, metrics, complete=False)
            refreshed = self._with_sale(view, session, proceeds, snapshot)
            return self._sale_payload(snapshot, refreshed, replay=False, liquidity_before=before, liquidity_after=after)

    def liquidity(self) -> dict:
        with self.store.transaction():
            return self._liquidity_payload(self._read())

    def evaluation(self) -> dict:
        with self.store.transaction():
            view = self._read()
            return self._evaluation_payload(view)

    def complete(self) -> dict:
        with self.store.transaction():
            view = self._locked(lock_session=True, allow_complete=True)
            if view.evaluation and view.evaluation.is_complete:
                payload = self._evaluation_payload(view)
                payload["idempotent_replay"] = True
                return payload
            needed = view.rules.min_sales_for_completion
            if len(view.sales) < needed:
                noun = "asset" if needed == 1 else "assets"
                raise HTTPException(422, f"Sell at least {needed} {noun} before completing asset liquidation.")
            metrics = self._metrics(view)
            self.store.persist_evaluation(view, metrics, complete=True)
            payload = metrics_payload(metrics, completed=True)
            payload["idempotent_replay"] = False
            return payload

    def _read(self) -> LiquidationView:
        scenario = self.store.released_scenario()
        view = self.store.load(scenario, lock_session=False)
        if view.session is None:
            raise HTTPException(404, "Round 3 session has not been initialized.")
        return view

    def _locked(self, *, lock_session: bool = False, allow_complete: bool = False) -> LiquidationView:
        self.store.lock_team(self.store.team_id())
        scenario = self.store.released_scenario()
        view = self.store.load(scenario, lock_session=lock_session)
        if view.session is None:
            raise HTTPException(404, "Round 3 session has not been initialized.")
        if view.session.turn_status != "open":
            raise HTTPException(422, "This Round 3 session is finalized.")
        if view.rules.status != "open":
            raise HTTPException(422, "Asset liquidation is closed.")
        if not allow_complete and view.evaluation and view.evaluation.is_complete:
            raise HTTPException(422, "Asset liquidation is already complete for this team.")
        return view

    @staticmethod
    def _known_asset(view: LiquidationView, asset_id: str) -> CatalogAsset:
        asset = next((item for item in view.assets if item.asset_id == asset_id), None)
        if asset is None:
            raise HTTPException(404, "This asset is not available for liquidation.")
        return asset

    def _visible_asset(self, view: LiquidationView, asset_id: str) -> CatalogAsset:
        asset = self._known_asset(view, asset_id)
        if not asset.active:
            raise HTTPException(404, "This asset is not available for liquidation.")
        return asset

    def _sellable(self, view: LiquidationView, asset_id: str) -> CatalogAsset:
        asset = self._known_asset(view, asset_id)
        if not asset.active:
            raise HTTPException(422, "This asset is not available for liquidation.")
        return asset

    @staticmethod
    def _investigated_count(view: LiquidationView) -> int:
        return sum(1 for state in view.states.values() if state.is_investigated)

    @staticmethod
    def _sold_keys(view: LiquidationView) -> set[str]:
        return {sale.asset_key for sale in view.sales}

    def _ensure_sale_allowed(self, view: LiquidationView, asset: CatalogAsset) -> None:
        if asset.asset_id in self._sold_keys(view):
            raise HTTPException(422, "This asset has already been sold.")
        if len(view.sales) >= view.rules.max_sales:
            raise HTTPException(422, f"The sale allowance of {view.rules.max_sales} assets is exhausted.")

    def _marketplace(self, view: LiquidationView) -> dict:
        sold = self._sold_keys(view)
        cards = [
            public_card(asset, investigated=self._is_investigated(view, asset.asset_id), sold=asset.asset_id in sold)
            for asset in sorted(view.assets, key=lambda item: item.sort_order)
            if asset.active
        ]
        for card in cards:
            self._assert_public(card)
        investigated = self._investigated_count(view)
        return {
            "assets": cards,
            "investigation_credits_remaining": view.rules.investigation_limit - investigated,
            "investigation_limit": view.rules.investigation_limit,
            "assets_sold": len(view.sales),
            "sale_allowance_remaining": view.rules.max_sales - len(view.sales),
            "max_sales": view.rules.max_sales,
            "minimum_sales_for_completion": view.rules.min_sales_for_completion,
            "subround_status": view.rules.status,
        }

    def _detail(self, view: LiquidationView, asset: CatalogAsset) -> dict:
        investigated = self._is_investigated(view, asset.asset_id)
        payload = public_card(asset, investigated=investigated, sold=asset.asset_id in self._sold_keys(view))
        if investigated:
            payload["investigation_report"] = investigation_report(asset)
        else:
            self._assert_public(payload)
        return payload

    @staticmethod
    def _is_investigated(view: LiquidationView, asset_id: str) -> bool:
        state = view.states.get(asset_id)
        return state is not None and state.is_investigated

    @staticmethod
    def _assert_public(payload: dict) -> None:
        leaked = set(HIDDEN_FIELDS).intersection(payload)
        if leaked:
            raise HTTPException(500, "Asset liquidation tried to publish a hidden field.")

    def _liquidity_payload(self, view: LiquidationView) -> dict:
        assert view.session is not None
        current = view.session.available()
        target = view.rules.liquidity_target
        gap = None if target is None else evaluate([], current, target, view.rules.evaluation_horizon_years).remaining_liquidity_gap
        investigated = self._investigated_count(view)
        sold = len(view.sales)
        return {
            "current_liquidity": text_money(current),
            "liquidity_target": None if target is None else text_money(target),
            "remaining_liquidity_gap": None if gap is None else text_money(gap),
            "assets_investigated": investigated,
            "investigation_credits_remaining": view.rules.investigation_limit - investigated,
            "investigation_limit": view.rules.investigation_limit,
            "assets_sold": sold,
            "sale_allowance_remaining": view.rules.max_sales - sold,
            "max_sales": view.rules.max_sales,
            "minimum_sales_for_completion": view.rules.min_sales_for_completion,
            "subround_status": view.rules.status,
            "evaluation_horizon_years": view.rules.evaluation_horizon_years,
            "completed": bool(view.evaluation and view.evaluation.is_complete),
        }

    def _metrics(self, view: LiquidationView) -> EvaluationMetrics:
        assert view.session is not None
        return evaluate(list(view.sales), view.session.available(), view.rules.liquidity_target, view.rules.evaluation_horizon_years)

    def _evaluation_payload(self, view: LiquidationView) -> dict:
        completed = bool(view.evaluation and view.evaluation.is_complete)
        return metrics_payload(self._metrics(view), completed=completed)

    def _sale_payload(
        self,
        sale: SaleSnapshot,
        view: LiquidationView,
        *,
        replay: bool,
        liquidity_before: Decimal | None = None,
        liquidity_after: Decimal | None = None,
    ) -> dict:
        assert view.session is not None
        current = view.session.available()
        return {
            "sale_id": str(sale.sale_id),
            "asset_id": sale.asset_key,
            "book_value": text_money(sale.book_value),
            "net_proceeds": text_money(sale.net_selling_price),
            "immediate_loss": text_money(sale.immediate_loss),
            "liquidity_before": text_money(current if liquidity_before is None else liquidity_before),
            "liquidity_after": text_money(current if liquidity_after is None else liquidity_after),
            "liquidity_credited": not replay,
            "idempotent_replay": replay,
            "sale_status": "sold",
            "assets_sold": len(view.sales),
            "sale_allowance_remaining": view.rules.max_sales - len(view.sales),
        }

    @staticmethod
    def _with_sale(
        view: LiquidationView,
        session: SessionLiquidity,
        proceeds: Decimal,
        snapshot: SaleSnapshot,
    ) -> LiquidationView:
        updated = SessionLiquidity(
            session_id=session.session_id,
            state_revision=session.state_revision + 1,
            turn_status=session.turn_status,
            unrestricted_cash=session.unrestricted_cash + proceeds,
            unallocated_round2_reserve=session.unallocated_round2_reserve,
            committed_liquidity=session.committed_liquidity,
            realized_losses=session.realized_losses,
        )
        return LiquidationView(
            assets=view.assets,
            rules=view.rules,
            states=view.states,
            sales=(*view.sales, snapshot),
            session=updated,
            evaluation=view.evaluation,
            scenario=view.scenario,
        )
