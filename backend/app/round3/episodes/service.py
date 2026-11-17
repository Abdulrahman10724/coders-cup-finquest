"""Episode use-cases. The client never supplies trust, pressure, flags, or money."""

from __future__ import annotations

from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException

from app.round3.borrowers.money import money
from app.round3.episodes.capacity import CAPACITY_VERSION, recovery_capacity
from app.round3.episodes.engine import (
    SETTLED,
    EpisodeError,
    EpisodeRun,
    ask,
    assert_public_safe,
    choose,
    migrate_unsettled_run,
    needs_migration,
    new_episode,
    pinned_score_version,
    proceed,
    public_view,
    script_for,
)
from app.round3.episodes.formula import day15_outstanding, payments_received
from app.round3.episodes.scoring import score_episode
from app.round3.episodes.stories import EPISODES_BY_ID


def compatibility_score(run: EpisodeRun) -> Decimal:
    """Score under the version pinned to this episode (stored in compatibility_score)."""
    return score_episode(run, pinned_score_version(run))


class EpisodeService:
    def __init__(self, store) -> None:
        self.store = store

    def _call(self, action):
        try:
            return action()
        except EpisodeError as exc:
            raise HTTPException(exc.status, exc.message) from exc

    def eligible(self):
        return self._call(self._eligible)

    def open(self, borrower_id: str):
        return self._call(lambda: self._open(borrower_id))

    def ask(self, borrower_id: str, question_id: str):
        return self._call(lambda: self._mutate(borrower_id, lambda run: ask(run, question_id)))

    def proceed(self, borrower_id: str):
        return self._call(lambda: self._mutate(borrower_id, proceed))

    def choose(self, borrower_id: str, option_id: str):
        return self._call(lambda: self._mutate(borrower_id, lambda run: choose(run, option_id), settle=True))

    def _view(self, run: EpisodeRun) -> dict:
        run.bank_cash = self.store.bank_cash()
        payload = public_view(run)
        assert_public_safe(payload)
        return payload

    def _eligible(self):
        cards = []
        for contract in self.store.funded_contracts():
            script = EPISODES_BY_ID.get(contract.borrower_id)
            if script is None:
                continue
            run = self.store.load(contract.borrower_id)
            _accrued, outstanding = day15_outstanding(
                contract.principal, contract.annual_interest_rate, contract.payments_received,
            )
            if outstanding <= 0 and run is None:
                continue
            shown = run.initial_outstanding if run is not None else outstanding
            cards.append({
                "borrower_id": script.borrower_id,
                "name": script.name,
                "business_name": script.business_name,
                "outstanding": f"{shown:.4f}",
                "state": run.current_state if run else "NOT_STARTED",
                "recovered_amount": None if run is None or run.recovered_amount is None else f"{run.recovered_amount:.4f}",
            })
        return {"borrowers": cards, "count": len(cards)}

    def _open(self, borrower_id: str) -> dict:
        script_for(borrower_id)
        with self.store.transaction():
            self.store.lock(borrower_id)
            existing = self.store.load(borrower_id)
            if existing is not None:
                self._migrate(existing)
                return self._view(existing)
            contract = self.store.funded_contract(borrower_id)
            if contract is None:
                raise EpisodeError(404, "This borrower was not funded by your Round 2 contract.")
            accrued, outstanding = day15_outstanding(
                contract.principal, contract.annual_interest_rate, contract.payments_received,
            )
            if outstanding <= 0:
                raise EpisodeError(422, "This loan has no Day-15 balance left to negotiate.")
            capacity = recovery_capacity(borrower_id, outstanding)
            run = new_episode(
                team_id=self.store.team_id(),
                borrower_id=borrower_id,
                contract_id=contract.contract_id,
                principal=contract.principal,
                annual_interest_rate=contract.annual_interest_rate,
                accrued_interest=accrued,
                payments=contract.payments_received,
                outstanding=outstanding,
                capacity=capacity,
                capacity_version=CAPACITY_VERSION,
                route=contract.route_status,
                default=contract.default_reason,
            )
            self.store.save(run)
            return self._view(run)

    def _migrate(self, run: EpisodeRun, save: bool = True) -> None:
        """Explicit migration of an unsettled episode before any action (MIGRATION_POLICY)."""
        contract = self.store.funded_contract(run.borrower_id)
        default = contract.default_reason if contract is not None else None
        if not needs_migration(run, default):
            return
        route = contract.route_status if contract is not None else "unknown"
        if migrate_unsettled_run(run, route, default) and save:
            self.store.save(run)

    def _mutate(self, borrower_id: str, action, settle: bool = False) -> dict:
        script_for(borrower_id)
        with self.store.transaction():
            self.store.lock(borrower_id)
            run = self.store.load(borrower_id)
            if run is None:
                raise EpisodeError(404, "Open the negotiation before taking this action.")
            if run.team_id != self.store.team_id():
                raise EpisodeError(404, "This negotiation belongs to another team.")
            before_credited = run.cash_credited
            self._migrate(run, save=False)
            action(run)
            if settle and run.current_state == SETTLED and not before_credited:
                run.compatibility_score = compatibility_score(run)
                self.store.credit(run)
                run.cash_credited = True
            self.store.save(run)
            return self._view(run)


def contract_from_mapping(row: dict) -> "FundedContract":
    authoritative = row.get("authoritative_calculations") or {}
    if not isinstance(authoritative, dict):
        authoritative = {}
    principal = money(row["approved_amount"])
    rate = Decimal(str(row.get("annual_interest_rate") or 0))
    paid = payments_received(authoritative)
    return FundedContract(
        borrower_id=row["borrower_id"],
        contract_id=row.get("contract_id"),
        principal=principal,
        annual_interest_rate=rate,
        duration_months=row.get("duration_months"),
        payments_received=paid,
        route_status=row.get("route_status") or "unknown",
        default_reason=row.get("default_reason"),
    )


class FundedContract:
    def __init__(
        self,
        borrower_id: str,
        contract_id: UUID | None,
        principal: Decimal,
        annual_interest_rate: Decimal,
        duration_months: int | None,
        payments_received: Decimal,
        route_status: str = "unknown",
        default_reason: str | None = None,
    ) -> None:
        if route_status not in {"restricted", "clear", "unknown"}:
            raise ValueError(f"Unknown route status {route_status!r}.")
        if default_reason not in (None, "restricted_route", "not_creditworthy"):
            raise ValueError(f"Unknown default reason {default_reason!r}.")
        self.borrower_id = borrower_id
        self.contract_id = contract_id
        self.principal = money(principal)
        self.annual_interest_rate = Decimal(str(annual_interest_rate))
        self.duration_months = duration_months
        self.payments_received = money(payments_received)
        # Server-only Round 2 organizer truth. "unknown" is never treated as clear.
        self.route_status = route_status
        # Server-only: Round 2 organizer data says this loan should never have been made.
        self.default_reason = default_reason
