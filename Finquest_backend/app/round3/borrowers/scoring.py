"""Editable scoring weights. Change these three numbers together; they must sum to 1."""

from decimal import Decimal

from app.round3.borrowers.models import ScoringWeights

DEFAULT_WEIGHTS = ScoringWeights(
    financial_recovery=Decimal("0.50"),
    deal_quality=Decimal("0.30"),
    negotiation_effectiveness=Decimal("0.20"),
)


def require_weights(weights: ScoringWeights) -> ScoringWeights:
    total = weights.financial_recovery + weights.deal_quality + weights.negotiation_effectiveness
    if total != Decimal("1.00") and total != Decimal("1"):
        raise ValueError("Borrower scoring weights must sum to 1.")
    return weights
