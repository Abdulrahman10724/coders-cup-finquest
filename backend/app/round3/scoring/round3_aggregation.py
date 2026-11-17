"""Combine Asset Liquidation and Borrower Recovery into a Round 3 score out of 100."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from app.round3.borrowers.money import text_money
from app.round3.scoring.scoring_config import (
    DEFAULT_SCORING_CONFIG,
    ScoringConfig,
    clamp_score,
    require_round3_weights,
)

ASSET_SCORE_MAXIMUM = Decimal("50")


@dataclass(frozen=True)
class Round3AggregateResult:
    round3_score: Decimal | None
    asset_score: Decimal | None
    borrower_score: Decimal | None
    asset_weighted: Decimal | None
    borrower_weighted: Decimal | None
    complete: bool
    config_version: str
    breakdown: dict[str, Any]

    def payload(self) -> dict[str, Any]:
        return {
            "round3_score": None if self.round3_score is None else text_money(self.round3_score),
            "asset_score": None if self.asset_score is None else text_money(self.asset_score),
            "borrower_aggregate_score": None
            if self.borrower_score is None
            else text_money(self.borrower_score),
            "asset_weighted_contribution": None
            if self.asset_weighted is None
            else text_money(self.asset_weighted),
            "borrower_weighted_contribution": None
            if self.borrower_weighted is None
            else text_money(self.borrower_weighted),
            "complete": self.complete,
            "scoring_config_version": self.config_version,
            "breakdown": self.breakdown,
        }


def combine_round3(
    *,
    asset_score: Decimal | None,
    asset_complete: bool,
    borrower_score: Decimal | None,
    borrower_complete: bool,
    config: ScoringConfig | None = None,
) -> Round3AggregateResult:
    cfg = config or DEFAULT_SCORING_CONFIG
    weights = require_round3_weights(cfg.round3_weights)

    asset_weighted = None
    borrower_weighted = None
    if asset_score is not None:
        # Asset scoring is already out of 50 (selection 25 + value 15 + hints 10).
        asset_weighted = clamp_score(asset_score, maximum=ASSET_SCORE_MAXIMUM)
    if borrower_score is not None:
        # Borrower individual averages remain on a 0–100 scale; map to 50.
        borrower_weighted = clamp_score(borrower_score * weights.borrower_recovery)

    complete = (
        asset_complete
        and borrower_complete
        and asset_score is not None
        and borrower_score is not None
    )
    round3_score = None
    if complete:
        round3_score = clamp_score(asset_weighted + borrower_weighted)  # type: ignore[operator]

    breakdown = {
        "method": "asset_out_of_50_plus_borrower_half_of_100",
        "weights": {
            "asset_liquidation": text_money(weights.asset_liquidation),
            "borrower_recovery": text_money(weights.borrower_recovery),
        },
        "notes": [
            "Round 3 maximum is 100 (asset 50 + borrower 50).",
            "Asset decisions use selection / value preservation / hint interpretation.",
            "A final Round 3 score is null until both sub-rounds are complete.",
            "Provisional component scores may still be shown when incomplete.",
            f"Config version {cfg.version} ({cfg.notes})",
        ],
        "asset_complete": asset_complete,
        "borrower_complete": borrower_complete,
        "incomplete_reason": None
        if complete
        else (
            "Asset liquidation incomplete."
            if not asset_complete
            else "Borrower recovery incomplete."
            if not borrower_complete
            else "Component scores unavailable."
        ),
    }
    return Round3AggregateResult(
        round3_score=round3_score,
        asset_score=asset_score,
        borrower_score=borrower_score,
        asset_weighted=asset_weighted,
        borrower_weighted=borrower_weighted,
        complete=complete,
        config_version=cfg.version,
        breakdown=breakdown,
    )
