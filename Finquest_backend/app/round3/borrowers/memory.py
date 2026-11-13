"""In-memory negotiation store for tests. It does not replace PostgreSQL."""

import copy
import threading
from contextlib import contextmanager
from decimal import Decimal
from uuid import UUID

from app.round3.borrowers.models import LoanOverride, ScoringWeights, Session
from app.round3.borrowers.money import money, text_money
from app.round3.shared_liquidity import SessionCashBook


class MemoryDatabase:
    def __init__(self) -> None:
        self.sessions: dict[tuple[UUID, str], Session] = {}
        self.assignments: set[tuple[UUID, str]] = set()
        self.overrides: dict[tuple[UUID, str], LoanOverride] = {}
        self.weights: ScoringWeights | None = None
        self.cash_book: SessionCashBook | None = None
        self._lock = threading.Lock()

    def assign(self, team_id: UUID, borrower_id: str) -> None:
        self.assignments.add((team_id, borrower_id))

    def set_override(self, team_id: UUID, borrower_id: str, outstanding: Decimal, disbursed: Decimal | None) -> None:
        self.overrides[(team_id, borrower_id)] = LoanOverride(
            money(outstanding), None if disbursed is None else money(disbursed),
        )


class MemoryStore:
    def __init__(self, database: MemoryDatabase, team_id: UUID) -> None:
        self.database = database
        self._team_id = team_id

    def team_id(self) -> UUID:
        return self._team_id

    @contextmanager
    def transaction(self):
        with self.database._lock:
            yield

    def lock(self, borrower_id: str) -> None:
        del borrower_id

    def assigned_ids(self) -> list[str]:
        return [borrower_id for team_id, borrower_id in self.database.assignments if team_id == self._team_id]

    def is_assigned(self, borrower_id: str) -> bool:
        return (self._team_id, borrower_id) in self.database.assignments

    def load(self, borrower_id: str) -> Session | None:
        session = self.database.sessions.get((self._team_id, borrower_id))
        return None if session is None else copy.deepcopy(session)

    def save(self, session: Session) -> None:
        if session.team_id != self._team_id:
            raise PermissionError("A store cannot save another team's session.")
        previous = self.database.sessions.get((session.team_id, session.borrower_id))
        agreement_is_new = (
            session.agreement is not None
            and not (previous and previous.agreement and previous.agreement.persisted)
        )
        if agreement_is_new and session.agreement is not None:
            self._credit_agreement(session)
        session.persisted = True
        for message in session.messages:
            message.persisted = True
        for question in session.questions:
            question.persisted = True
        for turn in session.turns:
            turn.persisted = True
        for payment in session.payments:
            payment.persisted = True
        if session.offer is not None:
            session.offer.persisted = True
        if session.counteroffer is not None:
            session.counteroffer.persisted = True
        if session.agreement is not None:
            session.agreement.persisted = True
        if session.score is not None:
            session.score.persisted = True
        self.database.sessions[(session.team_id, session.borrower_id)] = copy.deepcopy(session)

    def _credit_agreement(self, session: Session) -> None:
        book = self.database.cash_book
        if book is None or session.agreement is None:
            return
        future = sum((payment.amount for payment in session.payments), Decimal("0"))
        book.credit(
            team_id=session.team_id,
            key=f"borrower-recovery:{session.session_id}",
            amount=session.agreement.immediate,
            future=future,
            entry_type="borrower_recovery",
            resource_key=session.borrower_id,
        )

    def shared_liquidity(self) -> dict | None:
        book = self.database.cash_book
        if book is None:
            return None
        session = book.sessions.get(self._team_id)
        if session is None:
            return None
        return {
            "available_liquidity": text_money(session.available()),
            "unrestricted_cash": text_money(session.unrestricted_cash),
        }

    def weights(self) -> ScoringWeights | None:
        return self.database.weights

    def loan_override(self, borrower_id: str) -> LoanOverride | None:
        return self.database.overrides.get((self._team_id, borrower_id))

    def save_override(self, borrower_id: str, outstanding: Decimal, disbursed: Decimal | None) -> None:
        self.database.set_override(self._team_id, borrower_id, outstanding, disbursed)
