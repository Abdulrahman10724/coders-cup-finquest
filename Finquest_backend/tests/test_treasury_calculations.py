from decimal import Decimal

import pytest

from app.treasury.calculations import (
    TreasuryCalculationError, calculate_metrics, cashflow_history, compare_records,
)
from app.treasury.rate_limit import ProcessRateLimiter
from fastapi import HTTPException


def test_veritaserum_reports_objective_differences_without_guilt_inference():
    rows = compare_records([
        {"id": "a", "declared_value": "100", "verified_value": "40",
         "declared_unit": "G", "verified_unit": "G", "declared_period": "p", "verified_period": "p"},
        {"id": "b", "declared_value": "10", "verified_value": "0",
         "declared_unit": "G", "verified_unit": "G", "declared_period": "p", "verified_period": "p"},
        {"id": "c", "declared_value": "10", "verified_value": None,
         "declared_unit": "G", "verified_unit": "G", "declared_period": "p", "verified_period": "p"},
        {"id": "d", "declared_value": "10", "verified_value": "10",
         "declared_unit": "G", "verified_unit": "percent", "declared_period": "p", "verified_period": "p"},
    ])
    assert rows[0]["difference"]["absolute"] == Decimal("60")
    assert rows[0]["difference"]["percentage"] == Decimal("1500") / Decimal("10")
    assert rows[1]["difference"]["percentage"] is None
    assert rows[2]["difference"]["status"] == "missing_verification"
    assert rows[3]["difference"]["status"] == "unit_mismatch"
    assert all("fraud" not in str(row).lower() for row in rows)


def test_pensieve_reconciles_and_preserves_anomalies():
    result = cashflow_history([
        {"period": "2026-01", "opening_balance": "10", "inflows": {"sales": "20"},
         "outflows": {"cost": "5"}, "debt_repayment": "5", "closing_balance": "20"},
        {"period": "2026-02", "opening_balance": "20", "inflows": {},
         "outflows": {"cost": "5"}, "debt_repayment": "0", "closing_balance": "20"},
    ])
    assert result["periods"][0]["net_cash_flow"] == Decimal("10")
    assert result["periods"][0]["reconciles"] is True
    assert result["periods"][1]["reconciles"] is False
    assert result["series"]["periods"] == ["2026-01", "2026-02"]


def test_balance_uses_approved_formula_vocabulary_and_handles_zero():
    definitions = [
        {"id": "net", "label": "Net", "formula": "subtract", "inputs": ["income", "cost"], "unit": "G"},
        {"id": "coverage", "label": "Coverage", "formula": "ratio", "inputs": ["income", "debt"], "unit": "ratio"},
    ]
    result = calculate_metrics(definitions, {"income": "30", "cost": "10", "debt": "0"})
    assert result[0]["value"] == Decimal("20")
    assert result[1]["value"] is None
    assert result[1]["warnings"] == ["division_by_zero"]
    with pytest.raises(TreasuryCalculationError, match="Unsupported"):
        calculate_metrics([{"id": "x", "label": "x", "formula": "eval", "inputs": ["income"]}], {"income": 1})


def test_expensive_operations_are_rate_limited():
    limiter = ProcessRateLimiter(limit=2, window_seconds=60)
    limiter.check("team:analysis")
    limiter.check("team:analysis")
    with pytest.raises(HTTPException) as error:
        limiter.check("team:analysis")
    assert error.value.status_code == 429
