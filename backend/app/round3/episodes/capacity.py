"""Versioned recovery-capacity rules. Each episode pins the version it started under.

ranges-only-v2 (active)
    The approved ending ranges are the recovery model: an episode can realise at most
    its Day-15 outstanding balance. The legacy catalog figures belonged to unrelated
    historic businesses ("Selwyn Glassworks", "Pendelton Skyroute", ...) and capped
    every Good ending at 45-69% of the balance, so they are no longer used.

catalog-scaled-capacity-v1 (legacy, kept only to describe historical episodes)
    Catalog cash on hand + expected inflow - obligation, scaled to the team's balance.

Settled episodes are never recomputed. Unsettled episodes move between versions only
through the explicit migration in engine.migrate_unsettled_run.
"""

from __future__ import annotations

from collections.abc import Callable
from decimal import Decimal

from app.round3.borrowers.catalog import BORROWERS_BY_ID
from app.round3.borrowers.engine import scale_borrower
from app.round3.borrowers.money import money

LEGACY_CAPACITY_VERSION = "catalog-scaled-capacity-v1"
CAPACITY_VERSION = "ranges-only-v2"


def _legacy_catalog_capacity(borrower_id: str, outstanding: Decimal) -> Decimal:
    outstanding = money(outstanding)
    if outstanding <= 0:
        return money(0)
    scaled = scale_borrower(BORROWERS_BY_ID[borrower_id], outstanding)
    return money(min(outstanding, money(scaled.capacity)))


def _ranges_only_capacity(borrower_id: str, outstanding: Decimal) -> Decimal:
    del borrower_id
    outstanding = money(outstanding)
    return outstanding if outstanding > 0 else money(0)


CAPACITY_RULES: dict[str, Callable[[str, Decimal], Decimal]] = {
    LEGACY_CAPACITY_VERSION: _legacy_catalog_capacity,
    CAPACITY_VERSION: _ranges_only_capacity,
}


def recovery_capacity(borrower_id: str, outstanding: Decimal, version: str = CAPACITY_VERSION) -> Decimal:
    try:
        rule = CAPACITY_RULES[version]
    except KeyError as exc:
        raise ValueError(f"Unknown capacity version {version!r}.") from exc
    return rule(borrower_id, outstanding)


def recovery_benchmark(borrower_id: str, outstanding: Decimal) -> Decimal:
    """Legacy offer-engine benchmark (used only by the legacy score rule)."""
    outstanding = money(outstanding)
    if outstanding <= 0:
        return money(0)
    catalog = BORROWERS_BY_ID[borrower_id]
    return money(scale_borrower(catalog, outstanding).recovery_benchmark)
