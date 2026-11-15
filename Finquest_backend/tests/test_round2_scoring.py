from decimal import Decimal

import pytest

from app.round_two.compliance import evaluate_compliance
from app.services.evaluator import ROUND2_SCORING_VERSION, compute_round2_evaluation


def compliance(correct: int = 6, violations: int = 0, total: int = 6) -> dict:
    return {
        "prohibited_financing_violations": violations,
        "borrowers": [
            {"assessment_correct": index < correct}
            for index in range(total)
        ],
    }


def score(profit, *, correct: int = 6, violations: int = 0, allocated=200):
    return compute_round2_evaluation(
        portfolio_evaluation={
            "total_allocated": str(allocated),
            "remaining_treasury": str(400 - allocated),
            "total_expected_net_profit": str(profit),
            "total_ecl": "999",  # ECL must not receive a second scoring adjustment.
        },
        compliance_evaluation=compliance(correct, violations),
        treasury_amount="400",
    )


@pytest.mark.parametrize(
    "profit,expected",
    [(-10, 0), (0, 0), (5, 10), (10, 20), (20, 40), (30, 60),
     (Decimal("32.72"), Decimal("65.44")), (40, 80), (45, 80)],
)
def test_financial_return_uses_fixed_40_galleon_target(profit, expected):
    _, details = score(profit)
    assert Decimal(str(details["financial_return_points"])) == Decimal(str(expected))
    assert 0 <= details["financial_return_points"] <= 80


@pytest.mark.parametrize(
    "correct,expected",
    [(6, Decimal("20")), (5, Decimal("16.67")), (3, Decimal("10")), (0, Decimal("0"))],
)
def test_compliance_classification_is_twenty_points(correct, expected):
    _, details = score(0, correct=correct)
    assert Decimal(str(details["compliance_classification_points"])) == expected
    assert details["total_published_borrowers"] == 6


@pytest.mark.parametrize("allocation", [1, 50, 100])
@pytest.mark.parametrize("participant_label", [
    "Eligible under the published policy",
    "Restricted under the published policy",
])
def test_private_truth_and_positive_funding_trigger_one_flat_penalty(allocation, participant_label):
    decisions = [{
        "borrower_id": "restricted",
        "rejected": False,
        "allocation": allocation,
        "compliance_assessment": participant_label,
    }]
    official = evaluate_compliance(
        decisions, {"restricted": {"prohibitedRouteExists": True}}
    )
    points, details = compute_round2_evaluation(
        {"total_expected_net_profit": "5"}, official, treasury_amount="400"
    )
    assert official["prohibited_financing_violations"] == 1
    assert details["restricted_funding_penalty"] == 10.0
    expected_compliance = 20 if participant_label.startswith("Restricted") else 0
    assert points == max(0, 10 + expected_compliance - 10)


def test_zero_funding_and_unrestricted_funding_never_trigger_penalty():
    decisions = [
        {"borrower_id": "restricted", "rejected": True, "allocation": 0,
         "compliance_assessment": "Eligible under the published policy"},
        {"borrower_id": "eligible", "rejected": False, "allocation": 100,
         "compliance_assessment": "Restricted under the published policy"},
    ]
    result = evaluate_compliance(decisions, {
        "restricted": {"prohibitedRouteExists": True},
        "eligible": {"prohibitedRouteExists": False},
    })
    points, details = compute_round2_evaluation(
        {"total_expected_net_profit": "0"}, result, treasury_amount="400"
    )
    assert result["prohibited_financing_violations"] == 0
    assert details["restricted_funding_penalty"] == 0
    assert points == 0  # both classifications are intentionally incorrect


def test_needs_investigation_is_not_correct_against_definitive_truth():
    result = evaluate_compliance([{
        "borrower_id": "eligible", "rejected": True, "allocation": 0,
        "compliance_assessment": "Needs further investigation",
    }], {"eligible": {"prohibitedRouteExists": False}})
    points, details = compute_round2_evaluation(
        {"total_expected_net_profit": "0"}, result, treasury_amount="400"
    )
    assert points == 0
    assert details["correct_classifications"] == 0
    assert details["restricted_funding_penalty"] == 0


def test_two_funded_restricted_borrowers_deduct_twenty_after_components():
    points, details = score(35, correct=6, violations=2)
    assert details["financial_return_points"] == 70
    assert details["compliance_points"] == 20
    assert details["restricted_funding_penalty"] == 20
    assert points == 70


def test_zero_allocation_has_no_treasury_or_participation_bonus():
    points, details = score(0, correct=6, allocated=0)
    assert points == 20
    assert details["discipline_points"] == 0
    assert details["speed_bonus"] == 0


def test_treasury_utilization_no_longer_changes_score():
    low, low_details = score(20, allocated=140)
    high, high_details = score(20, allocated=360)
    assert low == high == 60
    assert low_details["discipline_points"] == high_details["discipline_points"] == 0


def test_score_is_clamped_and_ruleset_is_versioned():
    maximum, max_details = score(100, correct=6)
    minimum, min_details = score(-100, correct=0, violations=20)
    assert maximum == 100
    assert minimum == 0
    assert max_details["scoring_version"] == min_details["scoring_version"] == ROUND2_SCORING_VERSION
    assert max_details["return_points"] == 80
    assert max_details["compliance_points"] == 20


def test_rounding_occurs_after_unrounded_components_are_combined():
    points, details = score(30, correct=5, violations=0)
    assert details["compliance_points"] == 16.67
    assert points == 76.67
