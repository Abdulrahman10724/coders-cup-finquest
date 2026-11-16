from decimal import Decimal
from pathlib import Path

import pytest
from fastapi import HTTPException

from app.content.loader import ContentValidationError, load_content
from app.repositories.finance import FinanceRepository
from app.round_two.compliance import evaluate_compliance, financial_ranking_key
from app.round_two.financial_engine import RoundTwoFinancialError, evaluate_loan, evaluate_portfolio


CONTENT = Path(__file__).resolve().parents[2] / "competition-content"


@pytest.fixture(scope="module")
def authored():
    return next(item for item in load_content(CONTENT)
                if item.key == "round-2-treasury-400-test" and item.version == 3)


@pytest.fixture(scope="module")
def rules(authored):
    return authored.public["financial_rules"]


def borrower(score=750, collateral=100, income=130, expenses=20, debt=10):
    return {"declaredPetition": {"monthlyIncome": income, "monthlyExpenses": expenses,
            "existingDebt": debt, "creditScore": score, "collateralValue": collateral}}


def test_scenario_preserves_six_borrowers_and_all_42_documents(authored):
    borrowers = authored.public["borrowers"]
    assert [item["key"] for item in borrowers] == ["elara", "rowan", "mira", "cassian", "lyra", "dorian"]
    assert sum(len(item["context"]["documents"]) for item in borrowers) == 42
    assert len({doc["id"] for item in borrowers for doc in item["context"]["documents"]}) == 42
    assert "organizer_truth" not in authored.public
    assert set(authored.private["organizer_truth"]) == {item["key"] for item in borrowers}


@pytest.mark.parametrize("score,expected", [(800, "3.00"), (725, "6.00"), (680, "10.00"),
                                               (620, "18.00"), (585, "30.00")])
def test_every_pd_band(score, expected, rules):
    result = evaluate_loan(borrower(score=score), 50, 10, 6, rules)
    assert str(result["base_pd_percent"]) == expected


@pytest.mark.parametrize("principal,expected", [(50, "20.00"), (75, "35.00"),
                                                   (100, "50.00"), (101, "70.00")])
def test_every_lgd_band(principal, expected, rules):
    result = evaluate_loan(borrower(collateral=100, income=1000, expenses=0, debt=0), principal, 10, 6, rules)
    assert str(result["lgd_percent"]) == expected


def test_no_collateral_uses_published_lgd_and_never_divides_by_zero(rules):
    result = evaluate_loan(borrower(collateral=0), 50, 10, 6, rules)
    assert result["ltv_percent"] is None
    assert result["lgd_percent"] == Decimal("80.00")


@pytest.mark.parametrize("income,expenses,debt,eligible", [(30, 20, 10, False), (29, 20, 10, False), (31, 20, 10, False)])
def test_zero_negative_and_positive_fcf(income, expenses, debt, eligible, rules):
    result = evaluate_loan(borrower(income=income, expenses=expenses, debt=debt), 10, 5, 3, rules)
    assert (result["fcf"] > 0) is (income - expenses - debt > 0)
    assert result["financially_eligible"] is eligible


def test_exactly_40_percent_is_eligible_and_above_is_not(rules):
    principal = Decimal("800") / Decimal("7")
    exact = evaluate_loan(borrower(collateral=400), principal, 20, 3, rules)
    above = evaluate_loan(borrower(collateral=400), principal + Decimal("0.1"), 20, 3, rules)
    assert exact["payment_burden_percent"] == Decimal("40.00") and exact["financially_eligible"]
    assert above["payment_burden_percent"] > 40 and not above["financially_eligible"]


@pytest.mark.parametrize("rate,months", [(5, 3), (20, 3), (5, 6), (20, 6), (5, 9), (20, 9)])
def test_interest_extremes_and_all_durations_are_deterministic(rate, months, rules):
    first = evaluate_loan(borrower(), 50, rate, months, rules)
    second = evaluate_loan(borrower(), "50", str(rate), str(months), rules)
    assert first == second
    displayed_formula = first["expected_interest"] - first["ecl"] - first["processing_cost"]
    assert abs(first["expected_net_profit"] - displayed_formula) <= Decimal("0.01")


@pytest.mark.parametrize("burden,expected_adjustment", [(40, 0), (41, 3), (56, 7), (71, 12)])
def test_every_payment_burden_adjustment_band(burden, expected_adjustment, rules):
    # FCF is 100; solve the published 3-month flat-interest formula for the target burden.
    principal = Decimal(burden) * Decimal(3) / Decimal("1.0125")
    result = evaluate_loan(borrower(score=800, income=130, expenses=20, debt=10), principal, 5, 3, rules)
    assert result["adjusted_pd_percent"] == Decimal(3 + expected_adjustment).quantize(Decimal("0.01"))


def _decisions(authored, approved=None):
    approved = approved or {}
    return [{"borrower_id": item["key"], "rejected": item["key"] not in approved,
             "allocation": approved.get(item["key"], 0),
             "annual_interest_rate": 10 if item["key"] in approved else None,
             "duration_months": 6 if item["key"] in approved else None}
            for item in authored.public["borrowers"]]


def test_zero_allocations_and_exact_400_portfolio(authored, rules):
    borrowers = [item["context"] for item in authored.public["borrowers"]]
    zero = evaluate_portfolio(borrowers, _decisions(authored), rules)
    exact = evaluate_portfolio(borrowers, _decisions(authored, {"elara": 110, "rowan": 140, "mira": 95, "cassian": 55}), rules)
    assert zero["total_allocated"] == 0 and zero["rejected_borrower_count"] == 6
    assert exact["total_allocated"] == 400 and exact["remaining_treasury"] == 0


def test_portfolio_rejects_request_and_treasury_violations(authored, rules):
    borrowers = [item["context"] for item in authored.public["borrowers"]]
    with pytest.raises(RoundTwoFinancialError, match="outside"):
        evaluate_portfolio(borrowers, _decisions(authored, {"elara": 111}), rules)
    with pytest.raises(RoundTwoFinancialError, match="treasury"):
        evaluate_portfolio(borrowers, _decisions(authored, {"elara": 110, "rowan": 140, "mira": 95, "cassian": 60}), rules)


def test_compliance_truth_is_separate_and_ranking_is_stable(authored, rules):
    decisions = _decisions(authored, {"rowan": 100})
    for decision in decisions:
        decision["compliance_assessment"] = "Eligible under the published policy"
    compliance = evaluate_compliance(decisions, authored.private["organizer_truth"])
    portfolio = evaluate_portfolio([item["context"] for item in authored.public["borrowers"]], decisions, rules)
    assert compliance["prohibited_financing_violations"] == 1
    assert financial_ranking_key(portfolio, compliance) == financial_ranking_key(portfolio, compliance)


def test_evidence_citation_must_belong_to_the_selected_borrower(authored):
    scenario = {"public_content": authored.public}
    elara = authored.public["borrowers"][0]["context"]
    rowan = authored.public["borrowers"][1]["context"]
    decision = {
        "borrower_id": elara["id"],
        "evidence_pins": [rowan["documents"][0]["id"]],
        "evidence_citations": [],
    }
    repository = FinanceRepository(None, None)  # type: ignore[arg-type]
    with pytest.raises(HTTPException) as exc:
        repository._validate_workspace_decisions(scenario, [decision])
    assert exc.value.status_code == 422
    assert exc.value.detail["code"] == "INVALID_DOCUMENT"


def test_organizer_benchmark_contracts_meet_the_new_40_percent_ceiling(authored, rules):
    submitted = []
    for item in authored.public["borrowers"]:
        benchmark = authored.private["organizer_benchmarks"][item["key"]]
        allocation = Decimal(benchmark["principal_galleons"])
        submitted.append({
            "borrower_id": item["key"],
            "rejected": allocation == 0,
            "allocation": allocation,
            "annual_interest_rate": benchmark["annual_interest_percent"],
            "duration_months": benchmark["duration_months"],
        })
    result = evaluate_portfolio([item["context"] for item in authored.public["borrowers"]], submitted, rules)
    assert all(
        line["financially_eligible"]
        for line in result["lines"] if line["decision"] == "APPROVED"
    )


def test_retired_investigation_questions_are_never_sent_to_participants(authored):
    """The Round 2 question module was removed; published content may still carry the bank."""
    class Conn:
        def execute(self, query, params=None):
            class R:
                def __init__(self, row=None, rows=None): self.row, self.rows = row, rows or []
                def fetchone(self): return self.row
                def fetchall(self): return self.rows
            if "from public.financial_scenarios" in query:
                return R({"id": 1, "public_payload": authored.public})
            return R(rows=[])
    scenario = FinanceRepository(Conn(), None).scenario()  # type: ignore[arg-type]
    assert "investigation_question_bank" not in scenario["public_content"]
    assert "investigation_question_bank" in authored.public  # authored content left unchanged
    assert len(scenario["public_content"]["borrowers"]) == 6


def test_content_without_the_retired_question_bank_still_validates(authored):
    import copy
    from app.content.loader import _validate_round2_credit_council

    without = copy.copy(authored)
    public = copy.deepcopy(authored.public)
    public.pop("investigation_question_bank")
    object.__setattr__(without, "public", public)
    _validate_round2_credit_council(without, public["borrowers"])
