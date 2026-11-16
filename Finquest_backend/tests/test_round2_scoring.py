from decimal import Decimal

import pytest

from app.round_two.compliance import evaluate_compliance
from app.services.evaluator import (
    ROUND2_SCORING_VERSION,
    compute_round2_benchmark_evaluation,
    compute_round2_evaluation,
)


KEYS = ["elara", "rowan", "mira", "cassian", "lyra", "dorian"]
REQUESTS = {"elara": 110, "rowan": 140, "mira": 95, "cassian": 120, "lyra": 85, "dorian": 100}
TARGETS = {"elara": 55, "rowan": 64, "mira": 59, "cassian": 68, "lyra": 69, "dorian": 0}


def benchmark(allocations=None, prohibited=()):
    allocations = allocations or TARGETS
    return compute_round2_benchmark_evaluation(
        [{"borrower_id": key, "allocation": allocations[key]} for key in KEYS],
        [{"key": key, "requested_amount": str(REQUESTS[key])} for key in KEYS],
        {key: {"principal_galleons": str(TARGETS[key])} for key in KEYS},
        {key: {"prohibitedRouteExists": key in prohibited} for key in KEYS},
    )


def compliance(correct: int = 6, violations: int = 0, total: int = 6) -> dict:
    return {
        "prohibited_financing_violations": violations,
        "borrowers": [{"assessment_correct": index < correct} for index in range(total)],
    }


def score(profit, *, correct=6, violations=0, benchmark_points="40", allocated=200):
    return compute_round2_evaluation(
        portfolio_evaluation={
            "total_allocated": str(allocated),
            "remaining_treasury": str(400 - allocated),
            "total_expected_net_profit": str(profit),
            "total_ecl": "999",
        },
        compliance_evaluation=compliance(correct, violations),
        benchmark_evaluation={"points_unrounded": str(benchmark_points)},
        treasury_amount="400",
    )


def test_exact_benchmarks_sum_to_exactly_forty_before_display_rounding():
    result = benchmark()
    assert Decimal(result["points_unrounded"]) == Decimal("40")
    assert len(result["borrowers"]) == 6


def test_one_above_and_below_are_symmetric_and_two_is_lower():
    below = benchmark({**TARGETS, "elara": 54})
    above = benchmark({**TARGETS, "elara": 56})
    two_below = benchmark({**TARGETS, "elara": 53})
    assert Decimal(below["points_unrounded"]) == Decimal(above["points_unrounded"])
    assert Decimal(two_below["points_unrounded"]) < Decimal(below["points_unrounded"])


def test_larger_positive_target_deviation_scores_less():
    one = benchmark({**TARGETS, "elara": 54})
    nine = benchmark({**TARGETS, "elara": 46})
    assert Decimal(nine["points_unrounded"]) < Decimal(one["points_unrounded"])


@pytest.mark.parametrize("allocation,expected_ratio", [(0, 1), (50, Decimal("0.5")), (100, 0)])
def test_zero_target_is_request_normalized_without_division_by_zero(allocation, expected_ratio):
    result = benchmark({**TARGETS, "dorian": allocation})
    line = next(item for item in result["borrowers"] if item["borrower_id"] == "dorian")
    assert Decimal(line["accuracy_points_unrounded"]) == (Decimal("40") / Decimal("6")) * Decimal(expected_ratio)


def test_official_prohibited_truth_overrides_positive_organizer_benchmark():
    result = benchmark({**TARGETS, "rowan": 0}, prohibited={"rowan"})
    rowan = next(item for item in result["borrowers"] if item["borrower_id"] == "rowan")
    assert rowan["organizer_benchmark"] == "64"
    assert rowan["effective_benchmark"] == "0"
    assert rowan["effective_target_reason"] == "official_prohibited_truth"


@pytest.mark.parametrize(
    "profit,expected",
    [(-10, 0), (0, 0), (10, 10), (25, 25), (Decimal("32.72"), Decimal("32.72")), (40, 40), (50, 40)],
)
def test_financial_return_uses_fixed_40_galleon_target(profit, expected):
    _, details = score(profit)
    assert Decimal(str(details["financial_return_points"])) == Decimal(str(expected))
    assert 0 <= details["financial_return_points"] <= 40


@pytest.mark.parametrize("correct,expected", [(6, 20), (5, Decimal("16.67")), (3, 10), (0, 0)])
def test_compliance_classification_is_twenty_points(correct, expected):
    _, details = score(0, correct=correct)
    assert Decimal(str(details["compliance_classification_points"])) == Decimal(str(expected))


def test_private_truth_and_positive_funding_trigger_flat_penalty_independent_of_label():
    for participant_label in ("Eligible under the published policy", "Restricted under the published policy"):
        official = evaluate_compliance(
            [{"borrower_id": "restricted", "rejected": False, "allocation": 1, "compliance_assessment": participant_label}],
            {"restricted": {"prohibitedRouteExists": True}},
        )
        points, details = compute_round2_evaluation(
            {"total_expected_net_profit": "5"}, official,
            benchmark_evaluation={"points_unrounded": "0"}, treasury_amount="400",
        )
        expected_compliance = 20 if participant_label.startswith("Restricted") else 0
        assert official["prohibited_financing_violations"] == 1
        assert details["restricted_funding_penalty"] == 10
        assert points == max(0, 5 + expected_compliance - 10)


def test_two_funded_restricted_borrowers_deduct_twenty_after_components():
    points, details = score(35, correct=6, violations=2)
    assert details["benchmark_accuracy_points"] == 40
    assert details["financial_return_points"] == 35
    assert details["compliance_points"] == 20
    assert details["restricted_funding_penalty"] == 20
    assert points == 75


def test_score_is_clamped_and_versioned():
    maximum, maximum_details = score(100, correct=6, benchmark_points=40)
    minimum, minimum_details = score(-100, correct=0, violations=20, benchmark_points=0)
    assert maximum == 100
    assert minimum == 0
    assert maximum_details["scoring_version"] == minimum_details["scoring_version"] == ROUND2_SCORING_VERSION


def test_rounding_occurs_after_unrounded_components_are_combined():
    points, details = score(30, correct=5, benchmark_points=40)
    assert details["compliance_points"] == 16.67
    assert points == 86.67
