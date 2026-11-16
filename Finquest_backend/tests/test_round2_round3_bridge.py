"""Unit tests for Round 2 → Round 3 loan import, unlock, and liquidity formula."""

from decimal import Decimal
from uuid import UUID

import pytest

from app.round3.borrowers.catalog import BORROWERS_BY_ID
from app.round3.borrowers.engine import scale_borrower
from app.round3.borrowers.memory import MemoryDatabase
from app.round3.borrowers.round2_bridge import (
    ROUND2_KEY_TO_ROUND3_ID,
    Round2LoanRecord,
    UnavailableRound2Source,
    Round2NotAvailable,
    _outstanding_from_line,
    import_round2_loan,
)
from app.round3.engine import available_liquidity, opening_state


TEAM = UUID("10000000-0000-4000-8000-0000000000aa")


def test_round2_key_map_covers_all_six_credit_council_borrowers():
    assert set(ROUND2_KEY_TO_ROUND3_ID.keys()) == {
        "elara", "rowan", "mira", "cassian", "lyra", "dorian",
    }
    assert set(ROUND2_KEY_TO_ROUND3_ID.values()) == set(BORROWERS_BY_ID.keys())


def test_outstanding_is_day15_interest_not_total_repayment():
    from app.round3.borrowers.money import money
    from app.round3.episodes.formula import day15_outstanding

    accrued, expected = day15_outstanding(Decimal("45"), Decimal("8"), Decimal("0"))
    assert _outstanding_from_line(Decimal("45"), {"total_repayment": "49.5"}, Decimal("8")) == expected
    assert expected == money(Decimal("45") + accrued)
    assert expected != Decimal("49.5000")
    assert expected != Decimal("19.0600")
    assert _outstanding_from_line(Decimal("45"), {}, 0) == Decimal("45.0000")
    paid = _outstanding_from_line(
        Decimal("100"),
        {"payments_received": "10", "actual_payments_received": "25"},
        0,
    )
    assert paid == Decimal("90.0000")


def test_liquidity_formula_matches_partial_allocation_example():
    """TEST B: previous 200 + unused 85 = 285 opening available liquidity."""
    baseline = {
        "treasury_amount": "400",
        "total_allocated": "315",
        "remaining_treasury": "85",
        "exposures": {"a": "55", "b": "40", "c": "68", "d": "152"},
    }
    config = {
        "opening": {
            "unrestricted_cash": "200",
            "restricted_cash": "100",
            "minimum_required_reserves": "75",
            "outstanding_withdrawals": "180",
            "max_emergency_financing": "250",
            "financing_cost_rate": "0.05",
        },
        "assets": [],
        "liabilities": [],
        "released_events": [],
        "allowed_action_categories": [],
    }
    state = opening_state(baseline, config)
    assert state["unrestricted_cash"] == Decimal("200")
    assert state["unallocated_round2_reserve"] == Decimal("85")
    assert available_liquidity(state) == Decimal("285")


def test_liquidity_formula_full_and_zero_allocation():
    config = {
        "opening": {
            "unrestricted_cash": "200",
            "restricted_cash": "100",
            "minimum_required_reserves": "75",
            "outstanding_withdrawals": "180",
            "max_emergency_financing": "250",
            "financing_cost_rate": "0.05",
        },
        "assets": [],
        "liabilities": [],
        "released_events": [],
        "allowed_action_categories": [],
    }
    # TEST A — full 400 allocation → opening 200
    full = opening_state(
        {
            "treasury_amount": "400",
            "total_allocated": "400",
            "remaining_treasury": "0",
            "exposures": {"a": "400"},
        },
        config,
    )
    assert available_liquidity(full) == Decimal("200")

    # TEST C — zero allocation → opening 600
    none = opening_state(
        {
            "treasury_amount": "400",
            "total_allocated": "0",
            "remaining_treasury": "400",
            "exposures": {},
        },
        config,
    )
    assert available_liquidity(none) == Decimal("600")


def test_importing_actual_allocation_scales_recovery_thresholds():
    """TEST F — Elara funded at 45 G (not catalog 80,000) scales thresholds."""
    database = MemoryDatabase()
    catalog = BORROWERS_BY_ID["elara-vance"]
    import_round2_loan(
        database,
        Round2LoanRecord(TEAM, "elara-vance", Decimal("45"), Decimal("45")),
    )
    override = database.overrides[(TEAM, "elara-vance")]
    scaled = scale_borrower(catalog, override.outstanding)
    assert scaled.outstanding == Decimal("45.0000")
    ratio = Decimal("45") / catalog.outstanding
    assert scaled.recovery_benchmark == (catalog.recovery_benchmark * ratio).quantize(Decimal("0.0001"))


def test_unavailable_source_still_raises():
    with pytest.raises(Round2NotAvailable):
        UnavailableRound2Source().funded_loans()
