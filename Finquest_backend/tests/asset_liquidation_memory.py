"""In-memory liquidation store for transactional behavior tests.

It applies the same commit/rollback boundary the PostgreSQL adapter uses.
A failure after a sale row is staged restores the sale, the asset status,
and the shared liquidity balance together.
"""

from contextlib import contextmanager
from copy import deepcopy
from decimal import Decimal
from threading import Lock
from uuid import UUID, uuid4

from fastapi import HTTPException

from app.round3.asset_liquidation import (
    CatalogRules,
    LiquidationView,
    SaleWrite,
    ScenarioContext,
    StoredEvaluation,
    TeamAssetState,
)
from app.round3.liquidation_catalog import (
    CATALOG,
    EVALUATION_HORIZON_YEARS,
    INVESTIGATION_LIMIT,
    MAX_SALES,
    MIN_SALES_FOR_COMPLETION,
    SCENARIO_KEY,
)
from app.round3.liquidation_rules import EvaluationMetrics, SessionLiquidity


class MemoryLiquidationDatabase:
    def __init__(self):
        self.assets = list(CATALOG)
        self.rules = CatalogRules(
            status="open",
            liquidity_target=None,
            evaluation_horizon_years=EVALUATION_HORIZON_YEARS,
            investigation_limit=INVESTIGATION_LIMIT,
            max_sales=MAX_SALES,
            min_sales_for_completion=MIN_SALES_FOR_COMPLETION,
        )
        self.scenario = ScenarioContext(
            scenario_id=UUID("64000000-0000-4000-8000-000000000003"),
            scenario_key=SCENARIO_KEY,
            round_id=UUID("61000000-0000-4000-8000-000000000003"),
        )
        self.sales: list[tuple[UUID, object]] = []
        self.states: dict[tuple[UUID, str], TeamAssetState] = {}
        self.sessions: dict[UUID, SessionLiquidity] = {}
        self.evaluations: dict[tuple[UUID, UUID], dict] = {}
        self.ledger: list[dict] = []
        self.released = True
        self.fail_credit = False
        self.lock = Lock()

    def add_team(self, team_id: UUID, *, unrestricted, reserve, committed, turn_status="open") -> None:
        self.sessions[team_id] = SessionLiquidity(
            session_id=uuid4(),
            state_revision=1,
            turn_status=turn_status,
            unrestricted_cash=unrestricted,
            unallocated_round2_reserve=reserve,
            committed_liquidity=committed,
            realized_losses=Decimal("0.0000"),
        )

    def snapshot(self) -> dict:
        return deepcopy({
            "assets": self.assets,
            "rules": self.rules,
            "sales": self.sales,
            "states": self.states,
            "sessions": self.sessions,
            "evaluations": self.evaluations,
            "ledger": self.ledger,
            "released": self.released,
        })

    def restore(self, snapshot: dict) -> None:
        self.assets = snapshot["assets"]
        self.rules = snapshot["rules"]
        self.sales = snapshot["sales"]
        self.states = snapshot["states"]
        self.sessions = snapshot["sessions"]
        self.evaluations = snapshot["evaluations"]
        self.ledger = snapshot["ledger"]
        self.released = snapshot["released"]


class MemoryLiquidationStore:
    def __init__(self, database: MemoryLiquidationDatabase, team_id: UUID, user_id: UUID):
        self.db = database
        self._team_id = team_id
        self._user_id = user_id

    def team_id(self) -> UUID:
        return self._team_id

    @contextmanager
    def transaction(self):
        self.db.lock.acquire()
        snapshot = self.db.snapshot()
        try:
            yield
        except BaseException:
            self.db.restore(snapshot)
            raise
        finally:
            self.db.lock.release()

    def lock_team(self, team_id: UUID) -> None:
        if team_id != self._team_id:
            raise HTTPException(403, "This account is not assigned to an active competition team.")

    def released_scenario(self) -> ScenarioContext:
        if not self.db.released:
            raise HTTPException(403, "Round 3 crisis scenario has not been released.")
        return self.db.scenario

    def load(self, scenario: ScenarioContext, *, lock_session: bool) -> LiquidationView:
        del lock_session
        if scenario.scenario_key != self.db.scenario.scenario_key:
            raise HTTPException(404, "Asset liquidation has not been published for this scenario.")
        team_id = self._team_id
        sales = tuple(sale for owner, sale in self.db.sales if owner == team_id)
        states = {asset_id: state for (owner, asset_id), state in self.db.states.items() if owner == team_id}
        stored = self.db.evaluations.get((team_id, scenario.scenario_id))
        return LiquidationView(
            assets=tuple(self.db.assets),
            rules=self.db.rules,
            states=dict(states),
            sales=sales,
            session=self.db.sessions.get(team_id),
            evaluation=None if stored is None else StoredEvaluation(is_complete=stored["is_complete"]),
            scenario=scenario,
        )

    def mark_investigated(self, team_id: UUID, scenario_key: str, asset_key: str) -> None:
        del scenario_key
        if not any(asset.asset_id == asset_key for asset in self.db.assets):
            raise HTTPException(404, "This asset is not available for liquidation.")
        current = self.db.states.get((team_id, asset_key))
        self.db.states[(team_id, asset_key)] = TeamAssetState(
            is_investigated=True,
            sale_status="available" if current is None else current.sale_status,
        )

    def persist_sale(self, sale: SaleWrite) -> None:
        team_id = sale.team_id
        asset_key = sale.snapshot.asset_key
        if any(owner == team_id and item.asset_key == asset_key for owner, item in self.db.sales):
            raise HTTPException(422, "This asset has already been sold.")
        if any(owner == team_id and item.idempotency_key == sale.snapshot.idempotency_key for owner, item in self.db.sales):
            raise HTTPException(409, "Idempotency key was already used for a different request.")
        current = self.db.states.get((team_id, asset_key))
        self.db.sales.append((team_id, sale.snapshot))
        self.db.states[(team_id, asset_key)] = TeamAssetState(
            is_investigated=False if current is None else current.is_investigated,
            sale_status="sold",
        )
        if self.db.fail_credit:
            raise RuntimeError("simulated ledger failure")
        session = self.db.sessions[team_id]
        self.db.sessions[team_id] = SessionLiquidity(
            session_id=session.session_id,
            state_revision=session.state_revision + 1,
            turn_status=session.turn_status,
            unrestricted_cash=session.unrestricted_cash + sale.proceeds,
            unallocated_round2_reserve=session.unallocated_round2_reserve,
            committed_liquidity=session.committed_liquidity,
            realized_losses=session.realized_losses + sale.realized_loss_posted,
        )
        self.db.ledger.append({
            "team_id": team_id,
            "round_id": sale.round_id,
            "scenario_id": sale.scenario_id,
            "transaction_type": "asset_liquidation",
            "amount": sale.proceeds,
            "asset_id": asset_key,
            "sale_id": sale.snapshot.sale_id,
            "actor_user_id": self._user_id,
        })

    def persist_evaluation(self, view: LiquidationView, metrics: EvaluationMetrics, *, complete: bool) -> None:
        key = (self._team_id, view.scenario.scenario_id)
        current = self.db.evaluations.get(key)
        self.db.evaluations[key] = {
            "is_complete": complete or bool(current and current["is_complete"]),
            "metrics": metrics,
        }
