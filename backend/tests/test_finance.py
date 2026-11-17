from decimal import Decimal
from pathlib import Path

import pytest

from app.content.loader import load_content
from app.finance.calculations import BorrowerRule, FinancialValidationError, ScenarioRule, calculate


CONTENT = Path(__file__).resolve().parents[2] / "competition-content"


def rule(key: str) -> ScenarioRule:
    value = next(item.public for item in load_content(CONTENT) if item.key == key)
    return ScenarioRule(
        treasury=Decimal(value["treasury_amount"]), reserve=Decimal(value["reserve_requirement"]),
        amount_policy=value["amount_policy"], allow_partial=value["allow_partial"],
        minimum=Decimal(value["minimum_loan"]),
        maximum=Decimal(value["maximum_loan"]) if value["maximum_loan"] is not None else None,
        borrowers=tuple(BorrowerRule(key=item["key"], requested=Decimal(item["requested_amount"]))
                        for item in value["borrowers"]),
    )


def test_two_configurations_use_same_calculation_code():
    a = calculate(rule("round-2-treasury-400-test"), {"borrower-a": 100, "borrower-b": 50})
    b = calculate(rule("round-2-treasury-600-test"), {"borrower-x": "200.25", "borrower-y": "100.50"})
    assert a["total_allocated"] == Decimal("150") and a["remaining_treasury"] == Decimal("250")
    assert b["total_allocated"] == Decimal("300.75") and b["remaining_treasury"] == Decimal("299.25")


def test_budget_request_partial_zero_and_malformed_rules():
    configured = rule("round-2-treasury-400-test")
    assert calculate(configured, {})["total_allocated"] == 0
    assert calculate(configured, {"borrower-a": 50})["lines"][0]["shortfall"] == 50
    with pytest.raises(FinancialValidationError, match="maximum/request"):
        calculate(configured, {"borrower-a": 101})
    with pytest.raises(FinancialValidationError, match="integer"):
        calculate(configured, {"borrower-a": "10.5"})
    with pytest.raises(FinancialValidationError, match="valid monetary"):
        calculate(configured, {"borrower-a": "not-money"})


def test_total_cannot_consume_required_reserve():
    configured = rule("round-2-treasury-600-test")
    with pytest.raises(FinancialValidationError, match="required reserve"):
        calculate(configured, {"borrower-x": "275.50", "borrower-y": "300"})
