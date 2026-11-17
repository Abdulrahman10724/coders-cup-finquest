"""Day-15 outstanding balance and ending-position recovery math.

Annual interest is a percentage: 8 means 8 percent, divided by 100 exactly once.
Interest is simple and non-compounding over the first 15 days of a 365-day year.
Only verified payments already on the ledger are subtracted, and only once.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from app.round3.borrowers.money import money

CRISIS_DAYS = Decimal(15)
YEAR_DAYS = Decimal(365)
HUNDRED = Decimal(100)

STANDARD_RANGES: dict[str, tuple[Decimal, Decimal]] = {
    "good": (Decimal("0.75"), Decimal("0.90")),
    "middle": (Decimal("0.45"), Decimal("0.60")),
    "bad": (Decimal("0.15"), Decimal("0.30")),
}
DORIAN_RANGES: dict[str, tuple[Decimal, Decimal]] = {
    "middle": (Decimal("0.35"), Decimal("0.45")),
    "bad": (Decimal("0.10"), Decimal("0.20")),
}

PAYMENT_KEYS = ("payments_received", "actual_payments_received", "verified_payments")


def normalize_annual_rate(annual_interest_rate: Decimal | int | str | None) -> Decimal:
    """Convert a percentage figure into a fraction exactly once."""
    if annual_interest_rate is None:
        return Decimal(0)
    return Decimal(str(annual_interest_rate)) / HUNDRED


def payments_received(authoritative: dict[str, Any] | None) -> Decimal:
    """Read one verified payment total. Later aliases are not added on top."""
    authoritative = authoritative or {}
    for key in PAYMENT_KEYS:
        if key in authoritative and authoritative[key] is not None:
            return money(authoritative[key])
    return money(0)


def day15_outstanding(
    principal: Decimal | int | str,
    annual_interest_rate: Decimal | int | str | None,
    payments: Decimal | int | str = 0,
) -> tuple[Decimal, Decimal]:
    """Return (accrued_interest, outstanding), both rounded to Galleon 4dp."""
    principal_amount = money(principal)
    paid = money(payments)
    if paid < 0:
        paid = money(0)
    rate = normalize_annual_rate(annual_interest_rate)
    accrued = money(principal_amount * rate * CRISIS_DAYS / YEAR_DAYS)
    outstanding = money(principal_amount + accrued - paid)
    if outstanding < 0:
        outstanding = money(0)
    return accrued, outstanding


def ending_position(
    *,
    trust: int,
    pressure: int,
    hidden_choice_used: bool,
    flags: set[str],
    position_bonuses: dict[str, Decimal],
) -> tuple[Decimal, dict[str, str]]:
    """Position inside an ending range. Hidden bonus applies only when the option was used."""
    position = Decimal("0.30")
    hidden_bonus = Decimal("0.20") if hidden_choice_used else Decimal(0)
    position += hidden_bonus
    trust_bonus = min(Decimal("0.30"), Decimal("0.10") * Decimal(max(0, trust - 1)))
    position += trust_bonus
    pressure_penalty = Decimal("0.10") * Decimal(max(0, pressure - 1))
    position -= pressure_penalty
    applied_flags: dict[str, str] = {}
    for flag, bonus in position_bonuses.items():
        if flag in flags:
            position += Decimal(bonus)
            applied_flags[flag] = format(Decimal(bonus), "f")
    unclamped = position
    if position < 0:
        position = Decimal(0)
    elif position > 1:
        position = Decimal(1)
    breakdown = {
        "base": "0.30",
        "hidden_choice_bonus": format(hidden_bonus, "f"),
        "trust": str(trust),
        "trust_bonus": format(trust_bonus, "f"),
        "pressure": str(pressure),
        "pressure_penalty": format(pressure_penalty, "f"),
        "flag_bonuses": applied_flags,
        "unclamped": format(unclamped, "f"),
        "position": format(position, "f"),
    }
    return position, breakdown


def recovery_ratio(range_min: Decimal, range_max: Decimal, position: Decimal) -> Decimal:
    if position < 0 or position > 1:
        raise ValueError("Ending position must stay between 0 and 1.")
    if range_max < range_min:
        raise ValueError("Recovery range is inverted.")
    ratio = range_min + position * (range_max - range_min)
    if ratio < range_min or ratio > range_max:
        raise ValueError("Recovery ratio left its ending range.")
    return ratio


def actual_recovery(
    outstanding: Decimal,
    ratio: Decimal,
    capacity: Decimal,
) -> tuple[Decimal, Decimal, str]:
    """Return (calculated, actual, clip_reason). Actual is never negative or above the caps."""
    outstanding = money(outstanding)
    capacity = money(capacity)
    if outstanding < 0 or capacity < 0 or ratio < 0:
        raise ValueError("Recovery inputs cannot be negative.")
    calculated = money(outstanding * ratio)
    actual = calculated
    reason = "none"
    if capacity < actual:
        actual = capacity
        reason = "capacity"
    if outstanding < actual:
        actual = outstanding
        reason = "outstanding" if reason == "none" else f"{reason}+outstanding"
    if actual < 0:
        actual = money(0)
    return calculated, actual, reason
