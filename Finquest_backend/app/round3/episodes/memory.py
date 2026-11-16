"""In-memory episode store for tests and local simulation."""

from __future__ import annotations

from contextlib import contextmanager
from decimal import Decimal
from uuid import UUID

from app.round3.borrowers.money import money
from app.round3.episodes.engine import EpisodeRun
from app.round3.episodes.service import FundedContract


class MemoryEpisodeStore:
    def __init__(self, team_id: UUID, contracts: list[FundedContract], opening_cash: Decimal | int | str = 0) -> None:
        self._team_id = team_id
        self.contracts = {item.borrower_id: item for item in contracts}
        self.runs: dict[str, EpisodeRun] = {}
        self.cash = money(opening_cash)
        self.credits: list[tuple[str, Decimal]] = []

    def team_id(self) -> UUID:
        return self._team_id

    @contextmanager
    def transaction(self):
        yield

    def lock(self, borrower_id: str) -> None:
        del borrower_id

    def funded_contracts(self) -> list[FundedContract]:
        return list(self.contracts.values())

    def funded_contract(self, borrower_id: str) -> FundedContract | None:
        return self.contracts.get(borrower_id)

    def load(self, borrower_id: str) -> EpisodeRun | None:
        return self.runs.get(borrower_id)

    def save(self, run: EpisodeRun) -> None:
        if run.team_id != self._team_id:
            raise PermissionError("Episode team mismatch.")
        self.runs[run.borrower_id] = run

    def credit(self, run: EpisodeRun) -> None:
        if run.cash_credited:
            return
        amount = money(run.recovered_amount or 0)
        if amount < 0:
            raise ValueError("Recovery credit cannot be negative.")
        key = f"{run.team_id}:{run.episode_id}"
        if any(existing == key for existing, _amount in self.credits):
            return
        self.credits.append((key, amount))
        self.cash = money(self.cash + amount)

    def bank_cash(self) -> Decimal:
        return self.cash
