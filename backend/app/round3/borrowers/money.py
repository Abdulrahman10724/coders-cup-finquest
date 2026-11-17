"""Galleon amounts for borrower negotiation. Four decimal places match the rest of the API."""

from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP

Q = Decimal("0.0001")
GAME_DATE = date(2026, 11, 12)
MAX_HORIZON_DAYS = 90
INSTALLMENT_GAP_DAYS = 14


def money(value: Decimal | int | str) -> Decimal:
    return Decimal(str(value)).quantize(Q, rounding=ROUND_HALF_UP)


def text_money(value: Decimal) -> str:
    return f"{money(value):.4f}"


def galleons(value: Decimal) -> str:
    """Dialogue form: 40000 -> 40,000."""
    amount = money(value)
    if amount == amount.to_integral():
        return f"{int(amount):,}"
    return f"{amount:,.4f}"


def add_days(days: int) -> date:
    return GAME_DATE + timedelta(days=days)
