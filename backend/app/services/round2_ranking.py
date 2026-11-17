"""Round 2 leaderboard ordering without changing official score values."""
from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any

from app.services.evaluator import ROUND2_SCORING_VERSION


def _decimal(value: Any) -> Decimal | None:
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        return None


def round2_competitive_key(entry: dict[str, Any]) -> tuple[Decimal, Decimal, Decimal, Decimal] | None:
    """Return the exact competitive key, or ``None`` for legacy/incomplete data."""
    if entry.get("round_2_scoring_version") != ROUND2_SCORING_VERSION:
        return None
    score = _decimal(entry.get("_round_2_score_exact", entry.get("round_2_score")))
    profit = _decimal(entry.get("round_2_expected_net_profit"))
    ecl = _decimal(entry.get("round_2_total_ecl"))
    remaining = _decimal(entry.get("round_2_remaining_treasury"))
    if None in (score, profit, ecl, remaining):
        return None
    return score, profit, ecl, remaining  # type: ignore[return-value]


def round2_display_sort_key(entry: dict[str, Any]) -> tuple:
    """Sort current complete records competitively and all others deterministically."""
    competitive = round2_competitive_key(entry)
    team_id = str(entry.get("team_id", ""))
    if competitive is not None:
        score, profit, ecl, remaining = competitive
        return (0, -score, -profit, ecl, -remaining, team_id)
    score = _decimal(entry.get("_round_2_score_exact", entry.get("round_2_score")))
    version = str(entry.get("round_2_scoring_version") or "")
    return (1, -(score if score is not None else Decimal("-1")), version, team_id)


def assign_round2_competitive_ranks(entries: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Assign competition ranks; team ID orders exact ties without breaking the tie."""
    ordered = sorted(entries, key=round2_display_sort_key)
    previous: tuple[Decimal, Decimal, Decimal, Decimal] | None = None
    current_rank: int | None = None
    competitive_position = 0
    for entry in ordered:
        key = round2_competitive_key(entry)
        if key is None:
            entry["round_2_rank"] = None
            entry["round_2_ranking_status"] = (
                "incompatible_scoring_version"
                if entry.get("round_2_scoring_version") not in (None, ROUND2_SCORING_VERSION)
                else "incomplete_tie_breaker_data"
            )
            continue
        competitive_position += 1
        if key != previous:
            current_rank = competitive_position
            previous = key
        entry["round_2_rank"] = current_rank
        entry["round_2_ranking_status"] = "ranked"
    return ordered
