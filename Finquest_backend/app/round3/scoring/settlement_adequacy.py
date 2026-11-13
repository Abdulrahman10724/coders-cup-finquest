"""Configurable settlement adequacy for borrower deal-quality compromise marks.

Preserves the existing 50/30/20 scoring structure. Replaces only the
sensible_compromise point band with threshold-driven adequacy when enabled.
"""

from __future__ import annotations

from decimal import Decimal

from app.round3.borrowers.money import text_money
from app.round3.scoring.scoring_config import BorrowerAdequacyThresholds, DEFAULT_SCORING_CONFIG


def settlement_adequacy_points(
    *,
    signed_total: Decimal,
    immediate: Decimal,
    capacity: Decimal,
    recovery_benchmark: Decimal,
    minimum_viable: Decimal,
    thresholds: BorrowerAdequacyThresholds | None = None,
) -> tuple[Decimal, str]:
    """Return compromise/adequacy points out of 15 and an explanation note.

    Scenario A — capacity 90G, settle 10G without cause: weak/poor marks.
    Scenario B — capacity 10G, settle 10G: strong marks (realistic low settlement).
    """
    th = thresholds or DEFAULT_SCORING_CONFIG.borrower_adequacy
    if capacity <= 0:
        return th.adequacy_poor_points, "Repayment capacity is not positive; adequacy cannot be established."

    capacity_ratio = signed_total / capacity
    benchmark_ratio = (
        immediate / recovery_benchmark if recovery_benchmark > 0 else Decimal("0")
    )

    # Matching a low capacity (Scenario B) is not penalized when the total sits near capacity.
    if capacity_ratio >= th.capacity_ratio_strong and (
        recovery_benchmark <= 0 or benchmark_ratio >= th.benchmark_ratio_adequate
    ):
        return th.adequacy_strong_points, (
            f"Settlement total {text_money(signed_total)} G is strong against capacity "
            f"{text_money(capacity)} G (ratio {text_money(capacity_ratio)})."
        )

    if capacity_ratio >= th.capacity_ratio_adequate and signed_total >= minimum_viable:
        return th.adequacy_adequate_points, (
            f"Settlement is adequate against capacity (ratio {text_money(capacity_ratio)})."
        )

    # Unnecessarily low recovery against high capacity (Scenario A).
    unused_capacity = Decimal("1") - capacity_ratio
    if unused_capacity >= th.under_settlement_capacity_gap and capacity_ratio <= th.capacity_ratio_weak:
        return th.adequacy_poor_points, (
            f"Settlement {text_money(signed_total)} G is unnecessarily low against realistic "
            f"capacity {text_money(capacity)} G (ratio {text_money(capacity_ratio)})."
        )

    if capacity_ratio >= th.capacity_ratio_weak or benchmark_ratio >= th.benchmark_ratio_weak:
        return th.adequacy_weak_points, (
            f"Settlement is weak but not empty against capacity/benchmark "
            f"(capacity ratio {text_money(capacity_ratio)}, benchmark ratio {text_money(benchmark_ratio)})."
        )

    return th.adequacy_poor_points, (
        f"Settlement adequacy is poor "
        f"(capacity ratio {text_money(capacity_ratio)}, benchmark ratio {text_money(benchmark_ratio)})."
    )
