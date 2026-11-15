"""Central Round 3 scoring aggregator.

Consumes authoritative asset evaluation metrics and stored borrower scores.
Does not reimplement asset sale or borrower negotiation business logic.
"""

from app.round3.scoring.asset_scoring import score_asset_liquidation
from app.round3.scoring.borrower_aggregation import aggregate_borrower_scores
from app.round3.scoring.round3_aggregation import combine_round3
from app.round3.scoring.score_summary import build_score_summary
from app.round3.scoring.scoring_config import (
    DEFAULT_SCORING_CONFIG,
    ScoringConfig,
    require_round3_weights,
    validate_asset_weights,
)

__all__ = [
    "DEFAULT_SCORING_CONFIG",
    "ScoringConfig",
    "aggregate_borrower_scores",
    "build_score_summary",
    "combine_round3",
    "require_round3_weights",
    "score_asset_liquidation",
    "validate_asset_weights",
]
