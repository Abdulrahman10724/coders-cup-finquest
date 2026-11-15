"""Future Round 2 loan import. This repository does not contain Round 2 records."""

from dataclasses import dataclass, field
from decimal import Decimal
from uuid import UUID

from app.round3.borrowers.catalog import BORROWERS_BY_ID
from app.round3.borrowers.models import NegotiationError
from app.round3.borrowers.money import money


class Round2NotAvailable(Exception):
    """Raised when code asks this repository for Round 2 funded loans."""


@dataclass(frozen=True)
class Round2LoanRecord:
    team_id: UUID
    borrower_id: str
    outstanding_balance: Decimal
    original_disbursed_amount: Decimal | None = None
    metadata: dict = field(default_factory=dict)


class UnavailableRound2Source:
    """Placeholder source. Do not invent Round 2 tables behind this class."""

    def funded_loans(self) -> list[Round2LoanRecord]:
        raise Round2NotAvailable(
            "Round 2 funded-loan records are not in this repository. "
            "When they exist, adapt them into Round2LoanRecord and pass each one to import_round2_loan."
        )


def import_round2_loan(target, record: Round2LoanRecord) -> None:
    """Write one team-specific balance. Shared personality, dialogue, and benchmarks stay in the catalog.

    `target` is a MemoryDatabase or any object with `set_override(team_id, borrower_id, outstanding, disbursed)`.
    The negotiation service scales that team's thresholds from the catalog using the imported outstanding balance.
    """
    if record.borrower_id not in BORROWERS_BY_ID:
        raise NegotiationError(404, "That borrower cannot be imported.")
    if record.outstanding_balance <= 0:
        raise NegotiationError(422, "An imported outstanding balance must be positive.")
    disbursed = None if record.original_disbursed_amount is None else money(record.original_disbursed_amount)
    target.set_override(record.team_id, record.borrower_id, money(record.outstanding_balance), disbursed)
