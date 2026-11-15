"""Assemble overall competition points from placeholders + Round 3."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from app.round3.borrowers.money import text_money
from app.round3.scoring.asset_scoring import AssetScoreResult
from app.round3.scoring.borrower_aggregation import BorrowerAggregateResult
from app.round3.scoring.round3_aggregation import Round3AggregateResult
from app.round3.scoring.scoring_config import Q


ZERO = Decimal("0.0000")


@dataclass(frozen=True)
class PreviousRoundPoints:
    round_number: int
    points: Decimal
    is_placeholder: bool
    source: str
    notes: str | None = None

    def payload(self) -> dict[str, Any]:
        return {
            "round_number": self.round_number,
            "points": text_money(self.points),
            "is_placeholder": self.is_placeholder,
            "source": self.source,
            "notes": self.notes,
        }


@dataclass(frozen=True)
class ScoreSummary:
    round1: PreviousRoundPoints
    round2: PreviousRoundPoints
    asset: AssetScoreResult
    borrower: BorrowerAggregateResult
    round3: Round3AggregateResult
    overall_points: Decimal
    overall_complete: bool

    def payload(self) -> dict[str, Any]:
        return {
            "round_1": self.round1.payload(),
            "round_2": self.round2.payload(),
            "asset_liquidation": self.asset.payload(),
            "borrower_recovery": self.borrower.payload(),
            "round_3": self.round3.payload(),
            "overall_competition_points": text_money(self.overall_points),
            "overall_complete": self.overall_complete,
            "notes": [
                "Round 1 and Round 2 points are placeholders until those scoring systems are wired.",
                "Placeholder updates never overwrite Round 3 component scores.",
                "Negative narrative endings do not make overall competition points negative.",
            ],
        }


def build_score_summary(
    *,
    round1: PreviousRoundPoints | None,
    round2: PreviousRoundPoints | None,
    asset: AssetScoreResult,
    borrower: BorrowerAggregateResult,
    round3: Round3AggregateResult,
) -> ScoreSummary:
    r1 = round1 or PreviousRoundPoints(
        round_number=1,
        points=ZERO,
        is_placeholder=True,
        source="missing_placeholder",
        notes="No Round 1 placeholder row; treated as 0.",
    )
    r2 = round2 or PreviousRoundPoints(
        round_number=2,
        points=ZERO,
        is_placeholder=True,
        source="missing_placeholder",
        notes="No Round 2 placeholder row; treated as 0.",
    )
    round3_points = round3.round3_score if round3.round3_score is not None else ZERO
    overall = (r1.points + r2.points + round3_points).quantize(Q)
    # Overall is "complete" only when Round 3 final exists; placeholders may still be provisional.
    overall_complete = round3.complete
    return ScoreSummary(
        round1=r1,
        round2=r2,
        asset=asset,
        borrower=borrower,
        round3=round3,
        overall_points=overall,
        overall_complete=overall_complete,
    )
