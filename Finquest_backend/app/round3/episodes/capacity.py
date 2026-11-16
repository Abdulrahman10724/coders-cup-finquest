"""Recovery capacity from the existing borrower catalog.

Capacity is the catalog realistic capacity (cash on hand + expected inflow
- obligation), scaled by this team's Day-15 outstanding divided by the catalog
outstanding. It is never treated as unlimited. The ratio is versioned so a
later organizer model can replace it without rewriting settled episodes.
"""

from __future__ import annotations

from decimal import Decimal

from app.round3.borrowers.catalog import BORROWERS_BY_ID
from app.round3.borrowers.engine import scale_borrower
from app.round3.borrowers.money import money

CAPACITY_VERSION = "catalog-scaled-capacity-v1"


def recovery_capacity(borrower_id: str, outstanding: Decimal) -> Decimal:
    outstanding = money(outstanding)
    if outstanding <= 0:
        return money(0)
    catalog = BORROWERS_BY_ID[borrower_id]
    scaled = scale_borrower(catalog, outstanding)
    capped = min(outstanding, money(scaled.capacity))
    return money(capped)


def recovery_benchmark(borrower_id: str, outstanding: Decimal) -> Decimal:
    """Existing benchmark, scaled the same way the offer engine already scales it."""
    outstanding = money(outstanding)
    if outstanding <= 0:
        return money(0)
    catalog = BORROWERS_BY_ID[borrower_id]
    return money(scale_borrower(catalog, outstanding).recovery_benchmark)
