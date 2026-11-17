"""Round 2 → Round 3 loan import and borrower unlock sync.

Reads the team's latest finalized loan_contracts / loan_contract_lines and maps
Credit Council borrower keys onto Round 3 negotiation borrower ids. Only
APPROVED lines with approved_amount > 0 become loan overrides + assignments;
zero, rejected, and stale seed assignments are revoked without deleting history.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any
from uuid import UUID

import psycopg

from app.round3.borrowers.catalog import BORROWERS_BY_ID
from app.round3.borrowers.models import NegotiationError
from app.round3.borrowers.money import money

# Credit Council keys (Round 2) → negotiation borrower ids (Round 3).
ROUND2_KEY_TO_ROUND3_ID: dict[str, str] = {
    "elara": "elara-vance",
    "rowan": "rowan-thorne",
    "mira": "mira-selwyn",
    "cassian": "cassian-vane",
    "lyra": "lyra-pendelton",
    "dorian": "dorian-blackwood",
}

ROUND3_ID_TO_ROUND2_KEY: dict[str, str] = {value: key for key, value in ROUND2_KEY_TO_ROUND3_ID.items()}


class Round2NotAvailable(Exception):
    """Raised when Round 2 funded loans cannot be resolved for this team."""


@dataclass(frozen=True)
class Round2LoanRecord:
    team_id: UUID
    borrower_id: str
    outstanding_balance: Decimal
    original_disbursed_amount: Decimal | None = None
    metadata: dict = field(default_factory=dict)


class UnavailableRound2Source:
    """Test/placeholder source that refuses to invent Round 2 rows."""

    def funded_loans(self) -> list[Round2LoanRecord]:
        raise Round2NotAvailable(
            "Round 2 funded-loan records are not available from this source."
        )


def import_round2_loan(target, record: Round2LoanRecord) -> None:
    """Write one team-specific balance. Shared personality stays in the catalog.

    `target` is a MemoryDatabase or any object with
    `set_override(team_id, borrower_id, outstanding, disbursed)`.
    """
    if record.borrower_id not in BORROWERS_BY_ID:
        raise NegotiationError(404, "That borrower cannot be imported.")
    if record.outstanding_balance <= 0:
        raise NegotiationError(422, "An imported outstanding balance must be positive.")
    disbursed = None if record.original_disbursed_amount is None else money(record.original_disbursed_amount)
    target.set_override(record.team_id, record.borrower_id, money(record.outstanding_balance), disbursed)


def _decimal(value: Any, default: Decimal | None = None) -> Decimal | None:
    if value is None:
        return default
    try:
        result = Decimal(str(value))
    except Exception:
        return default
    if not result.is_finite():
        return default
    return result


def _outstanding_from_line(
    approved: Decimal,
    authoritative: dict[str, Any] | None,
    annual_interest_rate: Any = 0,
) -> Decimal:
    """Day-15 balance: principal + 15/365 simple interest - verified payments.

    The contractual total repayment and any month-4 remaining-instalment figure
    are not the outstanding balance. Interest is a percentage divided by 100 once.
    """
    from app.round3.episodes.formula import day15_outstanding, payments_received

    _accrued, outstanding = day15_outstanding(
        approved,
        annual_interest_rate or 0,
        payments_received(authoritative or {}),
    )
    return outstanding


def is_positively_funded_line(decision: Any, approved_amount: Any) -> bool:
    """Round 3 unlock predicate: approved decision with principal strictly > 0."""
    if str(decision or "").strip().upper() != "APPROVED":
        return False
    try:
        return money(approved_amount or 0) > 0
    except Exception:
        return False


def load_funded_loans_from_contract(connection: psycopg.Connection, team_id: UUID) -> list[Round2LoanRecord]:
    """Load positive APPROVED Round 2 allocations for one team from the latest sealed contract."""
    contract = connection.execute(
        """select id from public.loan_contracts
           where team_id = %s
           order by finalized_at desc
           limit 1""",
        (team_id,),
    ).fetchone()
    if not contract:
        raise Round2NotAvailable("No finalized Round 2 loan contract exists for this team.")

    rows = connection.execute(
        """select fb.borrower_key, l.approved_amount, l.decision,
                  l.annual_interest_rate, l.duration_months, l.authoritative_calculations
           from public.loan_contract_lines l
           join public.financial_borrowers fb on fb.id = l.borrower_id and fb.scenario_id = l.scenario_id
           where l.contract_id = %s
           order by fb.sort_order""",
        (contract["id"],),
    ).fetchall()

    funded: list[Round2LoanRecord] = []
    for row in rows:
        key = str(row["borrower_key"])
        borrower_id = ROUND2_KEY_TO_ROUND3_ID.get(key)
        if borrower_id is None:
            # Legacy / test scenarios use non-Credit-Council keys — skip mapping.
            continue
        if not is_positively_funded_line(row.get("decision"), row.get("approved_amount")):
            continue
        approved = money(row["approved_amount"] or 0)
        authoritative = row.get("authoritative_calculations") or {}
        if not isinstance(authoritative, dict):
            authoritative = {}
        outstanding = _outstanding_from_line(approved, authoritative, row.get("annual_interest_rate"))
        if outstanding <= 0:
            continue
        funded.append(
            Round2LoanRecord(
                team_id=team_id,
                borrower_id=borrower_id,
                outstanding_balance=outstanding,
                original_disbursed_amount=approved,
                metadata={
                    "round2_key": key,
                    "decision": row.get("decision"),
                    "annual_interest_rate": str(row["annual_interest_rate"]) if row.get("annual_interest_rate") is not None else None,
                    "duration_months": row.get("duration_months"),
                    "monthly_instalment": authoritative.get("monthly_instalment"),
                    "total_repayment": authoritative.get("total_repayment"),
                    "total_interest": authoritative.get("total_interest"),
                },
            )
        )
    return funded


def _revoke_assignment(connection: psycopg.Connection, team_id: UUID, borrower_id: str) -> None:
    """Remove unlock eligibility only. Sessions, messages, agreements, and ledger stay intact."""
    connection.execute(
        """delete from public.round3_borrower_assignments
           where team_id = %s and borrower_id = %s""",
        (team_id, borrower_id),
    )
    connection.execute(
        """delete from public.round3_team_loan_overrides
           where team_id = %s and borrower_id = %s and source = 'round2_import'""",
        (team_id, borrower_id),
    )


def sync_team_round2_loans(connection: psycopg.Connection, team_id: UUID) -> dict[str, Any]:
    """Idempotently unlock funded borrowers and import their actual contracts.

    - Positive APPROVED Round 2 allocations → assignment + loan override (upsert).
    - Zero / rejected / missing allocations → assignment always removed.
    - Prior negotiation sessions/messages/agreements/ledger rows are preserved.
    - Safe to call repeatedly; does not credit liquidity.
    - If no Round 2 contract exists, all mapped assignments are revoked (seed cannot unlock).
    """
    all_ids = set(ROUND2_KEY_TO_ROUND3_ID.values())
    try:
        funded = load_funded_loans_from_contract(connection, team_id)
        no_contract = False
    except Round2NotAvailable:
        funded = []
        no_contract = True

    funded_ids = {record.borrower_id for record in funded}
    locked_ids = sorted(all_ids - funded_ids)

    connection.execute(
        "select pg_advisory_xact_lock(hashtextextended(%s, 0))",
        (f"round2-bridge:{team_id}",),
    )

    # Same validation as import_round2_loan, then set-based writes: a constant
    # number of round trips regardless of how many borrowers were funded.
    overrides = _CollectingOverrideTarget()
    for record in funded:
        import_round2_loan(overrides, record)
    if overrides.rows:
        connection.execute(
            """insert into public.round3_team_loan_overrides
                 (team_id, borrower_id, outstanding_balance, original_disbursed_amount, source)
               select %s, t.borrower_id, t.outstanding_balance, t.original_disbursed_amount, 'round2_import'
               from unnest(%s::text[], %s::numeric[], %s::numeric[])
                 as t(borrower_id, outstanding_balance, original_disbursed_amount)
               on conflict (team_id, borrower_id) do update set
                 outstanding_balance = excluded.outstanding_balance,
                 original_disbursed_amount = excluded.original_disbursed_amount,
                 source = 'round2_import',
                 updated_at = now()""",
            (team_id, [row[0] for row in overrides.rows], [row[1] for row in overrides.rows],
             [row[2] for row in overrides.rows]),
        )
        connection.execute(
            """insert into public.round3_borrower_assignments (team_id, borrower_id)
               select %s, unnest(%s::text[]) on conflict do nothing""",
            (team_id, [row[0] for row in overrides.rows]),
        )

    if locked_ids:
        # Always revoke stale unlock — even if a leftover session exists from testing.
        # Sessions, messages, agreements and ledger rows are never deleted.
        connection.execute(
            """delete from public.round3_borrower_assignments
               where team_id = %s and borrower_id = any(%s::text[])""",
            (team_id, locked_ids),
        )
        connection.execute(
            """delete from public.round3_team_loan_overrides
               where team_id = %s and borrower_id = any(%s::text[]) and source = 'round2_import'""",
            (team_id, locked_ids),
        )

    return {
        "synced": not no_contract,
        "reason": "no_contract" if no_contract else None,
        "funded": sorted(funded_ids),
        "locked": locked_ids,
        "loans": [
            {
                "borrower_id": record.borrower_id,
                "outstanding_balance": str(record.outstanding_balance),
                "original_disbursed_amount": str(record.original_disbursed_amount)
                if record.original_disbursed_amount is not None
                else None,
                **record.metadata,
            }
            for record in funded
        ],
    }


class _CollectingOverrideTarget:
    """Collects validated overrides so they can be written in one statement."""

    def __init__(self) -> None:
        self.rows: list[tuple[str, Decimal, Decimal | None]] = []

    def set_override(self, team_id: UUID, borrower_id: str, outstanding, disbursed) -> None:
        self.rows.append((borrower_id, outstanding, disbursed))


class _ConnectionOverrideTarget:
    """Adapter so import_round2_loan can write through a raw connection."""

    def __init__(self, connection: psycopg.Connection):
        self.connection = connection

    def set_override(self, team_id: UUID, borrower_id: str, outstanding, disbursed) -> None:
        self.connection.execute(
            """insert into public.round3_team_loan_overrides
                 (team_id, borrower_id, outstanding_balance, original_disbursed_amount, source)
               values (%s, %s, %s, %s, 'round2_import')
               on conflict (team_id, borrower_id) do update set
                 outstanding_balance = excluded.outstanding_balance,
                 original_disbursed_amount = excluded.original_disbursed_amount,
                 source = 'round2_import',
                 updated_at = now()""",
            (team_id, borrower_id, outstanding, disbursed),
        )


class ContractRound2Source:
    """Live Round 2 source backed by loan_contracts for one team."""

    def __init__(self, connection: psycopg.Connection, team_id: UUID):
        self.connection = connection
        self.team_id = team_id

    def funded_loans(self) -> list[Round2LoanRecord]:
        return load_funded_loans_from_contract(self.connection, self.team_id)
