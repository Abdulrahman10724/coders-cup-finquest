"""Round 2 finalization policy: hard structure versus soft financial risk.

Payment burden above the published ceiling remains an authoritative risk
signal. For the approved 40/40/20 scoring version it does not, by itself,
reject a structurally valid contract. Older or unknown scoring versions keep
the historical hard gate so previously published rules are not rewritten.
"""
from __future__ import annotations

from typing import Any, Iterable, Mapping

from fastapi import HTTPException

from app.services.evaluator import ROUND2_SCORING_VERSION


SOFT_PAYMENT_BURDEN_SCORING_VERSIONS = frozenset({ROUND2_SCORING_VERSION})
SCENARIO_VERSION_UNSUPPORTED_MESSAGE = (
    f"Round 2 content v3 ({ROUND2_SCORING_VERSION}) must be published by the organizer "
    "before contracts can be sealed. Your saved decisions are kept."
)


def _unsupported() -> HTTPException:
    return HTTPException(409, {
        "code": "SCENARIO_VERSION_UNSUPPORTED",
        "message": SCENARIO_VERSION_UNSUPPORTED_MESSAGE,
    })


def sealing_availability(
    public: Mapping[str, Any],
    private_payload: Mapping[str, Any] | None,
    borrower_keys: Iterable[str],
) -> dict[str, Any]:
    """Participant-safe readiness flag: no benchmarks or truth are exposed."""
    try:
        require_active_scoring_content(public, private_payload, borrower_keys)
    except HTTPException as exc:
        return {"available": False, **exc.detail}
    return {"available": True, "code": None, "message": None}


def require_active_scoring_content(
    public: Mapping[str, Any],
    private_payload: Mapping[str, Any] | None,
    borrower_keys: Iterable[str],
) -> None:
    """Refuse finalization unless the published content matches the active scorer.

    The 40/40/20 evaluator needs the server-only organizer benchmarks and truth.
    Legacy content (e.g. ``r2-ranking-v1``) is never scored by the new engine.
    Raised before any insert, so nothing is persisted on refusal.
    """
    version = str((public.get("scoring_policy") or {}).get("version") or "")
    if version != ROUND2_SCORING_VERSION:
        raise _unsupported()
    if not isinstance(private_payload, Mapping):
        raise _unsupported()
    keys = set(borrower_keys)
    for section in ("organizer_benchmarks", "organizer_truth"):
        value = private_payload.get(section)
        if not isinstance(value, Mapping) or not keys.issubset(value.keys()):
            raise _unsupported()
    benchmarks = private_payload["organizer_benchmarks"]
    for key in keys:
        entry = benchmarks.get(key)
        if not isinstance(entry, Mapping) or entry.get("principal_galleons") is None:
            raise _unsupported()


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