"""One unrestricted cash balance for asset sales and borrower recoveries.

Future instalments are recorded as memo commitments. They are never added to
unrestricted cash. A repeated key does not credit again.
"""

from dataclasses import replace
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException

from app.round3.liquidation_rules import SessionLiquidity


MONEY = Decimal("0.0001")


def money(value: Decimal | str | int) -> Decimal:
    return Decimal(value).quantize(MONEY)


class SessionCashBook:
    """In-memory stand-in for round3_financial_states plus its ledger.

    The source object is read on every credit. Asset-sale rollback replaces
    the session dict, so a stored dict reference would credit the detached copy.
    """

    def __init__(self, source) -> None:
        self.source = source
        self.seen: set[str] = set()

    @property
    def sessions(self) -> dict[UUID, SessionLiquidity]:
        return self.source.sessions

    @property
    def ledger(self) -> list[dict]:
        return self.source.ledger

    def credit(
        self,
        *,
        team_id: UUID,
        key: str,
        amount: Decimal,
        future: Decimal,
        entry_type: str,
        resource_key: str,
    ) -> bool:
        token = f"{team_id}:{key}"
        if token in self.seen:
            return False
        session = self.sessions.get(team_id)
        if session is None:
            raise HTTPException(404, "Round 3 session has not been initialized.")
        posted = money(amount)
        commitment = money(future)
        if posted < 0 or commitment < 0:
            raise HTTPException(422, "A liquidity credit cannot be negative.")
        self.seen.add(token)
        self.sessions[team_id] = replace(
            session,
            state_revision=session.state_revision + 1,
            unrestricted_cash=money(session.unrestricted_cash + posted),
        )
        self.ledger.append({
            "team_id": team_id,
            "entry_type": entry_type,
            "resource_key": resource_key,
            "amount": posted,
            "future_commitment": commitment,
            "direction": "credit",
        })
        if commitment > 0:
            self.ledger.append({
                "team_id": team_id,
                "entry_type": f"{entry_type}_commitment",
                "resource_key": resource_key,
                "amount": commitment,
                "future_commitment": commitment,
                "direction": "memo",
            })
        return True
