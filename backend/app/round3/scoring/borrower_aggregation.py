"""Aggregate individual borrower scores into a Round 3 borrower sub-round score.

Does not recompute borrower negotiation formulas. Reads stored final scores.
Missing finalized scores mark the sub-round incomplete (never silent zeros).
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from app.round3.borrowers.money import text_money
from app.round3.scoring.scoring_config import Q, clamp_score


ZERO = Decimal("0.0000")


@dataclass(frozen=True)
class BorrowerScoreRow:
    borrower_id: str
    name: str
    final_score: Decimal | None
    narrative_ending: str | None = None
    collected_cash: Decimal | None = None
    committed_recovery: Decimal | None = None
    status: str | None = None
    breakdown: dict[str, Any] | None = None


@dataclass(frozen=True)
class BorrowerAggregateResult:
    aggregate_score: Decimal | None
    complete: bool
    assigned_count: int
    scored_count: int
    expected_count: int
    individuals: list[BorrowerScoreRow]
    breakdown: dict[str, Any]

    def payload(self) -> dict[str, Any]:
        return {
            "aggregate_score": None if self.aggregate_score is None else text_money(self.aggregate_score),
            "complete": self.complete,
            "assigned_count": self.assigned_count,
            "scored_count": self.scored_count,
            "expected_count": self.expected_count,
            "individuals": [
                {
                    "borrower_id": row.borrower_id,
                    "name": row.name,
                    "final_score": None if row.final_score is None else text_money(row.final_score),
                    "narrative_ending": row.narrative_ending,
                    "collected_cash": None if row.collected_cash is None else text_money(row.collected_cash),
                    "committed_recovery": None
                    if row.committed_recovery is None
                    else text_money(row.committed_recovery),
                    "status": row.status,
                }
                for row in self.individuals
            ],
            "breakdown": self.breakdown,
        }


def aggregate_borrower_scores(
    rows: list[BorrowerScoreRow],
    *,
    expected_assigned: int | None = None,
) -> BorrowerAggregateResult:
    """Average finalized individual scores for the assigned borrower set.

    If an organizer assigns fewer than six borrowers, the assigned set is the
    expected set. Do not treat missing scores as zero.
    """
    assigned = list(rows)
    assigned_count = len(assigned)
    expected = expected_assigned if expected_assigned is not None else assigned_count
    scored = [row for row in assigned if row.final_score is not None]
    scored_count = len(scored)

    complete = assigned_count > 0 and scored_count == assigned_count and assigned_count == expected
    aggregate: Decimal | None = None
    if scored_count == assigned_count and assigned_count > 0:
        total = sum((row.final_score or ZERO for row in scored), ZERO)
        aggregate = clamp_score((total / Decimal(assigned_count)).quantize(Q))

    # Incomplete when any assigned borrower lacks a score, even if a provisional average exists.
    if scored_count < assigned_count or assigned_count == 0 or assigned_count != expected:
        complete = False
        # Do not publish a misleading aggregate as final when incomplete.
        if scored_count < assigned_count or assigned_count == 0:
            aggregate = None

    endings = {"positive": 0, "neutral": 0, "negative": 0}
    collected = ZERO
    committed = ZERO
    for row in scored:
        if row.narrative_ending in endings:
            endings[row.narrative_ending] += 1
        if row.collected_cash is not None:
            collected += row.collected_cash
        if row.committed_recovery is not None:
            committed += row.committed_recovery

    breakdown = {
        "method": "average_of_assigned_individual_final_scores",
        "notes": [
            "Individual borrower scores keep the 50/30/20 financial/deal/negotiation weights.",
            "Narrative endings do not set the score.",
            "Missing finalized borrower scores mark the sub-round incomplete.",
            "Future instalments are commitments and are not treated as immediate cash.",
        ],
        "endings": endings,
        "immediate_cash_collected": text_money(collected),
        "future_committed_recovery": text_money(committed),
        "provisional_scored_average": None
        if scored_count == 0
        else text_money(clamp_score(sum((r.final_score or ZERO for r in scored), ZERO) / Decimal(scored_count))),
        "incomplete_reason": None
        if complete
        else (
            "No borrowers are assigned."
            if assigned_count == 0
            else f"{assigned_count - scored_count} of {assigned_count} assigned borrowers lack finalized scores."
        ),
    }
    return BorrowerAggregateResult(
        aggregate_score=aggregate if complete else None,
        complete=complete,
        assigned_count=assigned_count,
        scored_count=scored_count,
        expected_count=expected,
        individuals=assigned,
        breakdown=breakdown,
    )
