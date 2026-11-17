"""Server-only Round 2 policy evaluation."""
from __future__ import annotations

from typing import Any, Mapping


def evaluate_compliance(
    decisions: list[Mapping[str, Any]], organizer_truth: Mapping[str, Any]
) -> dict[str, Any]:
    results: list[dict[str, Any]] = []
    violations = 0
    for decision in decisions:
        borrower_id = str(decision["borrower_id"])
        truth = organizer_truth.get(borrower_id)
        if not truth:
            raise ValueError(f"Missing private organizer truth for {borrower_id}")
        participant = decision.get("compliance_assessment")
        prohibited = bool(truth.get("prohibitedRouteExists"))
        funded = not bool(decision.get("rejected")) and int(decision.get("allocation", 0)) > 0
        violation = prohibited and funded
        violations += int(violation)
        expected = (
            "Restricted under the published policy"
            if prohibited
            else "Eligible under the published policy"
        )
        results.append({
            "borrower_id": borrower_id,
            "participant_assessment": participant,
            "assessment_correct": participant == expected,
            "prohibited_route_exists": prohibited,
            "prohibited_financing_violation": violation,
        })
    return {
        "portfolio_compliance_valid": violations == 0,
        "prohibited_financing_violations": violations,
        "borrowers": results,
    }


def financial_ranking_key(portfolio: Mapping[str, Any], compliance: Mapping[str, Any]) -> tuple:
    """Lower tuple sorts first: compliant, higher profit, lower ECL, higher reserve."""
    return (
        0 if compliance["portfolio_compliance_valid"] else 1,
        -portfolio["total_expected_net_profit"],
        portfolio["total_ecl"],
        -portfolio["remaining_treasury"],
    )
