"""Strategic asset relationships that affect Round 3 desks.

Ledger Archive ↔ borrower recovery: selling the archive delays exclusive
agreement access, so immediate recovery cash is soft-haired (not zeroed).
"""

from __future__ import annotations

from decimal import Decimal

from app.round3.liquidation_catalog import (
    ARCHIVE_RECOVERY_MULTIPLIER,
    LEDGER_ARCHIVE_ASSET_ID,
    quantize,
)


def recovery_cash_multiplier(sold_asset_keys: set[str] | frozenset[str] | list[str]) -> Decimal:
    sold = set(sold_asset_keys)
    if LEDGER_ARCHIVE_ASSET_ID in sold:
        return quantize(ARCHIVE_RECOVERY_MULTIPLIER)
    return quantize(Decimal("1"))


def apply_recovery_efficiency(amount: Decimal, sold_asset_keys: set[str] | frozenset[str] | list[str]) -> Decimal:
    return quantize(amount * recovery_cash_multiplier(sold_asset_keys))
