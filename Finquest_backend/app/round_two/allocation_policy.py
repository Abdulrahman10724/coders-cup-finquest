"""Round 2 finalization policy: hard structure versus soft financial risk.

Payment burden above the published ceiling remains an authoritative risk
signal. For the approved 40/40/20 scoring version it does not, by itself,
reject a structurally valid contract. Older or unknown scoring versions keep
the historical hard gate so previously published rules are not rewritten.
"""
from __future__ import annotations

from typing import Any, Mapping

from app.services.evaluator import ROUND2_SCORING_VERSION


SOFT_PAYMENT_BURDEN_SCORING_VERSIONS = frozenset({ROUND2_SCORING_VERSION})


def payment_burden_is_soft(scoring_policy_version: str | None) -> bool:
    """True when repayment burden is recorded and scored, not rejected."""
    return scoring_policy_version in SOFT_PAYMENT_BURDEN_SCORING_VERSIONS


def stretched_borrower_ids(portfolio: Mapping[str, Any]) -> list[str]:
    return [
        str(line["borrower_id"])
        for line in portfolio.get("lines", [])
        if "PAYMENT_BURDEN_EXCEEDED" in (line.get("ineligibility_reasons") or [])
    ]


def affordability_evaluation(
    portfolio: Mapping[str, Any],
    rules: Mapping[str, Any],
    *,
    blocks_finalization: bool,
) -> dict[str, Any]:
    """Private risk record. Contains no organizer benchmarks or compliance keys."""
    ceiling = str(rules.get("maximum_payment_burden_percent", "40"))
    borrowers: list[dict[str, Any]] = []
    for line in portfolio.get("lines", []):
        reasons = list(line.get("ineligibility_reasons") or [])
        burden = line.get("payment_burden_percent")
        borrowers.append({
            "borrower_id": str(line["borrower_id"]),
            "decision": line.get("decision"),
            "payment_burden_percent": None if burden is None else str(burden),
            "reference_ceiling_percent": ceiling,
            "financially_stretched": "PAYMENT_BURDEN_EXCEEDED" in reasons,
            "financially_eligible": bool(line.get("financially_eligible")),
            "ineligibility_reasons": reasons,
        })
    stretched = [item["borrower_id"] for item in borrowers if item["financially_stretched"]]
    return {
        "policy": "soft_reference" if not blocks_finalization else "hard_gate",
        "blocks_finalization": blocks_finalization,
        "reference_ceiling_percent": ceiling,
        "stretched_borrowers": stretched,
        "borrowers": borrowers,
    }