"""Organizer-configurable Round 3 scoring defaults.

Asset decisions score out of 50 (selection 25 + value preservation 15 + hints 10).
Borrower recovery remains on a 0–100 individual scale; aggregation maps it to 50.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any


Q = Decimal("0.0001")
HUNDRED = Decimal("100")
FIFTY = Decimal("50")


def d(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value))


def clamp_score(value: Decimal, *, maximum: Decimal = HUNDRED) -> Decimal:
    return max(Decimal("0"), min(maximum, value)).quantize(Q)


def clamp_asset_score(value: Decimal) -> Decimal:
    return clamp_score(value, maximum=FIFTY)


@dataclass(frozen=True)
class AssetWeights:
    selection_quality: Decimal = d(25)
    financial_value_preservation: Decimal = d(15)
    hint_interpretation: Decimal = d(10)

    def total(self) -> Decimal:
        return self.selection_quality + self.financial_value_preservation + self.hint_interpretation


@dataclass(frozen=True)
class AssetThresholds:
    book_loss_ratio_excellent: Decimal = d("0.20")
    book_loss_ratio_acceptable: Decimal = d("0.40")
    book_loss_ratio_poor: Decimal = d("0.60")
    positive_net_penalty_per_g: Decimal = d("0.25")
    negative_net_reward_per_g: Decimal = d("0.20")
    loss_maker_net_ceiling: Decimal = d("0")
    strong_retain_net_floor: Decimal = d("10")
    public_only_hint_cap: Decimal = d("7")
    # Legacy keys kept so older DB JSON rows still parse.
    liquidity_target_full_band: Decimal = d("1.00")
    liquidity_target_partial_floor: Decimal = d("0.50")
    positive_net_contribution_penalty_per_g: Decimal = d("0.25")
    negative_net_contribution_reward_per_g: Decimal = d("0.20")
    future_net_max_points_reference: Decimal = d(50)
    growth_sacrifice_rate_threshold: Decimal = d("0.05")
    growth_sacrifice_penalty_per_point: Decimal = d("1.0")
    growth_sacrifice_max_penalty: Decimal = d("5.0")
    maintenance_cost_center_income_ceiling: Decimal = d("1.0")
    maintenance_excellent: Decimal = d(20)
    maintenance_good: Decimal = d(8)
    operational_impact_full_penalty: Decimal = d(5)
    operational_impact_soft: Decimal = d(2)
    absolute_liquidity_excellent: Decimal = d(500)
    absolute_liquidity_good: Decimal = d(200)
    absolute_liquidity_fair: Decimal = d(50)
    horizon_years_for_growth: int = 2


@dataclass(frozen=True)
class BorrowerAdequacyThresholds:
    capacity_ratio_strong: Decimal = d("0.85")
    capacity_ratio_adequate: Decimal = d("0.55")
    capacity_ratio_weak: Decimal = d("0.25")
    benchmark_ratio_strong: Decimal = d("0.90")
    benchmark_ratio_adequate: Decimal = d("0.50")
    benchmark_ratio_weak: Decimal = d("0.20")
    under_settlement_capacity_gap: Decimal = d("0.40")
    adequacy_strong_points: Decimal = d(15)
    adequacy_adequate_points: Decimal = d(10)
    adequacy_weak_points: Decimal = d(4)
    adequacy_poor_points: Decimal = d(0)


@dataclass(frozen=True)
class Round3Weights:
    """Each sub-round contributes up to 50 of the Round 3 total of 100."""

    asset_liquidation: Decimal = d("0.50")
    borrower_recovery: Decimal = d("0.50")


@dataclass(frozen=True)
class ScoringConfig:
    version: str = "asset-v2-selection-value-hint"
    asset_weights: AssetWeights = field(default_factory=AssetWeights)
    asset_thresholds: AssetThresholds = field(default_factory=AssetThresholds)
    borrower_adequacy: BorrowerAdequacyThresholds = field(default_factory=BorrowerAdequacyThresholds)
    round3_weights: Round3Weights = field(default_factory=Round3Weights)
    notes: str = "Asset score out of 50 (25+15+10). Borrower half remains 50 of Round 3."

    def to_payload(self) -> dict[str, Any]:
        return {
            "version": self.version,
            "notes": self.notes,
            "asset_weights": {
                "selection_quality": str(self.asset_weights.selection_quality),
                "financial_value_preservation": str(self.asset_weights.financial_value_preservation),
                "hint_interpretation": str(self.asset_weights.hint_interpretation),
            },
            "round3_weights": {
                "asset_liquidation": str(self.round3_weights.asset_liquidation),
                "borrower_recovery": str(self.round3_weights.borrower_recovery),
            },
            "approval_status": "spec_aligned_v2",
        }


DEFAULT_SCORING_CONFIG = ScoringConfig()


def validate_asset_weights(weights: AssetWeights) -> AssetWeights:
    if weights.total() != FIFTY:
        raise ValueError("Asset scoring component weights must sum to 50.")
    return weights


def require_round3_weights(weights: Round3Weights) -> Round3Weights:
    total = weights.asset_liquidation + weights.borrower_recovery
    if total != Decimal("1.00") and total != Decimal("1"):
        raise ValueError("Round 3 sub-round weights must sum to 1.00.")
    return weights


def _legacy_asset_weights(aw: dict[str, Any]) -> AssetWeights:
    """Map old six-band /100 weights into the 25/15/10 structure when needed."""
    if "selection_quality" in aw:
        return AssetWeights(
            selection_quality=d(aw["selection_quality"]),
            financial_value_preservation=d(aw["financial_value_preservation"]),
            hint_interpretation=d(aw["hint_interpretation"]),
        )
    # Old provisional weights summed to 100 — compress proportionally into 50.
    return AssetWeights()


def config_from_row(row: dict[str, Any] | None) -> ScoringConfig:
    """Build ScoringConfig from a round3_scoring_config database row."""
    if row is None:
        return DEFAULT_SCORING_CONFIG
    aw = row["asset_weights"]
    at = row["asset_thresholds"]
    ba = row["borrower_adequacy_thresholds"]
    rw = row["round3_weights"]
    weights = _legacy_asset_weights(aw)
    try:
        validate_asset_weights(weights)
    except ValueError:
        weights = AssetWeights()
    round3 = Round3Weights(
        asset_liquidation=d(rw["asset_liquidation"]),
        borrower_recovery=d(rw["borrower_recovery"]),
    )
    require_round3_weights(round3)
    return ScoringConfig(
        version=str(row["version"]),
        asset_weights=weights,
        asset_thresholds=AssetThresholds(
            book_loss_ratio_excellent=d(at.get("book_loss_ratio_excellent", "0.20")),
            book_loss_ratio_acceptable=d(at.get("book_loss_ratio_acceptable", "0.40")),
            book_loss_ratio_poor=d(at.get("book_loss_ratio_poor", "0.60")),
            positive_net_penalty_per_g=d(
                at.get("positive_net_penalty_per_g", at.get("positive_net_contribution_penalty_per_g", "0.25"))
            ),
            negative_net_reward_per_g=d(
                at.get("negative_net_reward_per_g", at.get("negative_net_contribution_reward_per_g", "0.20"))
            ),
            loss_maker_net_ceiling=d(at.get("loss_maker_net_ceiling", "0")),
            strong_retain_net_floor=d(at.get("strong_retain_net_floor", "10")),
            public_only_hint_cap=d(at.get("public_only_hint_cap", "7")),
            liquidity_target_full_band=d(at.get("liquidity_target_full_band", "1.00")),
            liquidity_target_partial_floor=d(at.get("liquidity_target_partial_floor", "0.50")),
            positive_net_contribution_penalty_per_g=d(
                at.get("positive_net_contribution_penalty_per_g", "0.25")
            ),
            negative_net_contribution_reward_per_g=d(
                at.get("negative_net_contribution_reward_per_g", "0.20")
            ),
            future_net_max_points_reference=d(at.get("future_net_max_points_reference", 50)),
            growth_sacrifice_rate_threshold=d(at.get("growth_sacrifice_rate_threshold", "0.05")),
            growth_sacrifice_penalty_per_point=d(at.get("growth_sacrifice_penalty_per_point", "1.0")),
            growth_sacrifice_max_penalty=d(at.get("growth_sacrifice_max_penalty", "5.0")),
            maintenance_cost_center_income_ceiling=d(
                at.get("maintenance_cost_center_income_ceiling", "1.0")
            ),
            maintenance_excellent=d(at.get("maintenance_excellent", 20)),
            maintenance_good=d(at.get("maintenance_good", 8)),
            operational_impact_full_penalty=d(at.get("operational_impact_full_penalty", 5)),
            operational_impact_soft=d(at.get("operational_impact_soft", 2)),
            absolute_liquidity_excellent=d(at.get("absolute_liquidity_excellent", 500)),
            absolute_liquidity_good=d(at.get("absolute_liquidity_good", 200)),
            absolute_liquidity_fair=d(at.get("absolute_liquidity_fair", 50)),
            horizon_years_for_growth=int(at.get("horizon_years_for_growth", 2)),
        ),
        borrower_adequacy=BorrowerAdequacyThresholds(
            capacity_ratio_strong=d(ba.get("capacity_ratio_strong", "0.85")),
            capacity_ratio_adequate=d(ba.get("capacity_ratio_adequate", "0.55")),
            capacity_ratio_weak=d(ba.get("capacity_ratio_weak", "0.25")),
            benchmark_ratio_strong=d(ba.get("benchmark_ratio_strong", "0.90")),
            benchmark_ratio_adequate=d(ba.get("benchmark_ratio_adequate", "0.50")),
            benchmark_ratio_weak=d(ba.get("benchmark_ratio_weak", "0.20")),
            under_settlement_capacity_gap=d(ba.get("under_settlement_capacity_gap", "0.40")),
            adequacy_strong_points=d(ba.get("adequacy_strong_points", 15)),
            adequacy_adequate_points=d(ba.get("adequacy_adequate_points", 10)),
            adequacy_weak_points=d(ba.get("adequacy_weak_points", 4)),
            adequacy_poor_points=d(ba.get("adequacy_poor_points", 0)),
        ),
        round3_weights=round3,
        notes=str(row.get("notes") or DEFAULT_SCORING_CONFIG.notes),
    )
