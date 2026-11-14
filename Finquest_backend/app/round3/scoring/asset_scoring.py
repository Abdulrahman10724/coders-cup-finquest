"""Asset Liquidation scoring out of 100 from authoritative evaluation metrics.

Provisional unapproved formulas. Higher cash is not automatically better.
Future net contribution and maintenance are not double-counted.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from app.round3.liquidation_rules import EvaluationMetrics, SaleSnapshot, text_money
from app.round3.scoring.scoring_config import (
    DEFAULT_SCORING_CONFIG,
    ScoringConfig,
    clamp_score,
    d,
    validate_asset_weights,
)


ZERO = Decimal("0.0000")


@dataclass(frozen=True)
class AssetScoreResult:
    score: Decimal
    components: dict[str, Any]
    complete: bool

    def payload(self) -> dict[str, Any]:
        return {
            "score": text_money(self.score),
            "complete": self.complete,
            "components": self.components,
            "scoring_status": "provisional_unapproved",
        }


def _band_liquidity(
    cash: Decimal,
    gap: Decimal | None,
    target: Decimal | None,
    weight: Decimal,
    thresholds,
) -> tuple[Decimal, str]:
    """Reward meeting the liquidity need; excess cash alone does not raise the mark."""
    if cash <= ZERO and (target is None or gap is None):
        return ZERO, "No sale proceeds were recorded."
    if target is not None and target > ZERO and gap is not None:
        raised_toward = max(ZERO, target - gap)
        ratio = min(d(1), raised_toward / target)
        if ratio >= thresholds.liquidity_target_full_band:
            points = weight
            note = "Liquidity target fully covered by sale proceeds relative to the gap."
        elif ratio >= thresholds.liquidity_target_partial_floor:
            points = weight * (Decimal("0.55") + Decimal("0.45") * ratio)
            note = f"Partial target progress at ratio {text_money(ratio)}."
        elif ratio > ZERO:
            points = weight * Decimal("0.35") * ratio
            note = f"Limited target progress at ratio {text_money(ratio)}."
        else:
            points = ZERO
            note = "Sales did not reduce the liquidity gap."
        return clamp_score(points) if points <= weight else weight, note
    # No configured target: absolute bands (still not "more is always better" beyond excellent).
    if cash >= thresholds.absolute_liquidity_excellent:
        return weight, "Absolute liquidity raised reaches the excellent band (capped)."
    if cash >= thresholds.absolute_liquidity_good:
        return weight * Decimal("0.75"), "Absolute liquidity raised reaches the good band."
    if cash >= thresholds.absolute_liquidity_fair:
        return weight * Decimal("0.45"), "Absolute liquidity raised reaches the fair band."
    if cash > ZERO:
        return weight * Decimal("0.20"), "Some liquidity was raised below the fair band."
    return ZERO, "No liquidity was raised."


def _book_loss_points(metrics: EvaluationMetrics, weight: Decimal, thresholds) -> tuple[Decimal, str]:
    cash = metrics.total_net_cash_raised
    loss = metrics.total_immediate_book_value_loss
    if cash <= ZERO and loss <= ZERO:
        return weight * Decimal("0.5"), "No sales: neutral book-loss mark."
    book_proxy = cash + loss
    if book_proxy <= ZERO:
        return weight * Decimal("0.5"), "Unable to form a book-loss ratio; neutral mark."
    ratio = loss / book_proxy if loss > ZERO else ZERO
    if ratio <= thresholds.book_loss_ratio_excellent:
        return weight, f"Book-loss ratio {text_money(ratio)} is excellent."
    if ratio <= thresholds.book_loss_ratio_acceptable:
        span = thresholds.book_loss_ratio_acceptable - thresholds.book_loss_ratio_excellent
        progress = (thresholds.book_loss_ratio_acceptable - ratio) / span if span > ZERO else ZERO
        return weight * (Decimal("0.55") + Decimal("0.45") * progress), (
            f"Book-loss ratio {text_money(ratio)} is acceptable."
        )
    if ratio <= thresholds.book_loss_ratio_poor:
        span = thresholds.book_loss_ratio_poor - thresholds.book_loss_ratio_acceptable
        progress = (thresholds.book_loss_ratio_poor - ratio) / span if span > ZERO else ZERO
        return weight * Decimal("0.35") * progress, f"Book-loss ratio {text_money(ratio)} is poor."
    return ZERO, f"Book-loss ratio {text_money(ratio)} exceeds the poor band."


def _future_net_points(
    metrics: EvaluationMetrics,
    sales: list[SaleSnapshot],
    weight: Decimal,
    thresholds,
) -> tuple[Decimal, str, Decimal]:
    """Score preservation of future value. Positive sacrificed net is penalized.

    Growth sacrifice is applied once here (not again in maintenance).
    """
    annual = metrics.annual_net_contribution_sacrificed
    # Start near full marks; positive sacrificed net reduces; negative sacrificed net rewards.
    base = weight
    if annual > ZERO:
        penalty = min(weight, annual * thresholds.positive_net_contribution_penalty_per_g)
        base = weight - penalty
        note = (
            f"Sacrificed positive annual net contribution {text_money(annual)} G "
            f"(penalty {text_money(penalty)})."
        )
    elif annual < ZERO:
        reward = min(weight, (-annual) * thresholds.negative_net_contribution_reward_per_g)
        # Selling a cost-centre / loss-making book is sensible; reward from midpoint.
        base = (weight * Decimal("0.55")) + reward
        base = min(weight, base)
        note = (
            f"Disposed of negative annual net contribution {text_money(annual)} G "
            f"(reward applied once via net contribution, not income+maintenance separately)."
        )
    else:
        note = "No annual net contribution was sacrificed."

    growth_penalty = ZERO
    for sale in sales:
        if sale.future_growth_rate >= thresholds.growth_sacrifice_rate_threshold and sale.annual_net_contribution > ZERO:
            excess = sale.future_growth_rate - thresholds.growth_sacrifice_rate_threshold
            growth_penalty += excess * Decimal(100) * thresholds.growth_sacrifice_penalty_per_point
    growth_penalty = min(thresholds.growth_sacrifice_max_penalty, growth_penalty)
    points = max(ZERO, base - growth_penalty)
    if growth_penalty > ZERO:
        note += f" Growth sacrifice penalty {text_money(growth_penalty)} applied once."
    return min(weight, points), note, growth_penalty


def _maintenance_points(
    sales: list[SaleSnapshot],
    weight: Decimal,
    thresholds,
) -> tuple[Decimal, str]:
    """Reward disposing pure cost-centre assets only (income near zero).

    Income-generating assets already fold maintenance into annual net contribution.
    """
    saved = ZERO
    for sale in sales:
        if sale.annual_income <= thresholds.maintenance_cost_center_income_ceiling:
            saved += sale.annual_maintenance
    if saved >= thresholds.maintenance_excellent:
        return weight, f"Cost-centre maintenance saved {text_money(saved)} G (excellent band)."
    if saved >= thresholds.maintenance_good:
        return weight * Decimal("0.70"), f"Cost-centre maintenance saved {text_money(saved)} G (good band)."
    if saved > ZERO:
        return weight * Decimal("0.35"), f"Cost-centre maintenance saved {text_money(saved)} G (partial)."
    return ZERO, "No cost-centre maintenance savings credited (avoids double-counting with net contribution)."


def _operational_points(metrics: EvaluationMetrics, weight: Decimal, thresholds) -> tuple[Decimal, str]:
    impact = metrics.operational_impact
    if impact <= ZERO:
        return weight, "No operational impact from sales."
    if impact >= thresholds.operational_impact_full_penalty:
        return ZERO, f"Operational impact {text_money(impact)} hits the full-penalty band."
    if impact >= thresholds.operational_impact_soft:
        span = thresholds.operational_impact_full_penalty - thresholds.operational_impact_soft
        progress = (thresholds.operational_impact_full_penalty - impact) / span if span > ZERO else ZERO
        return weight * Decimal("0.45") * progress, (
            f"Operational impact {text_money(impact)} is in the soft-penalty band."
        )
    return weight * (Decimal(1) - impact / thresholds.operational_impact_soft * Decimal("0.40")), (
        f"Operational impact {text_money(impact)} is limited."
    )


def _target_achievement_points(
    gap: Decimal | None,
    target: Decimal | None,
    weight: Decimal,
) -> tuple[Decimal, str]:
    if target is None:
        return weight * Decimal("0.5"), "No liquidity target configured; neutral achievement mark."
    if gap is None:
        return weight * Decimal("0.5"), "Liquidity gap unavailable; neutral achievement mark."
    if gap <= ZERO:
        return weight, "Liquidity target achieved."
    if target <= ZERO:
        return weight, "Target is zero; treated as achieved."
    remaining_ratio = min(d(1), gap / target)
    points = weight * (Decimal(1) - remaining_ratio)
    return max(ZERO, points), f"Remaining liquidity gap ratio {text_money(remaining_ratio)}."


def score_asset_liquidation(
    metrics: EvaluationMetrics | None,
    sales: list[SaleSnapshot] | None = None,
    *,
    complete: bool,
    liquidity_target: Decimal | None = None,
    config: ScoringConfig | None = None,
) -> AssetScoreResult:
    """Calculate asset score from evaluation metrics and sale snapshots."""
    cfg = config or DEFAULT_SCORING_CONFIG
    weights = validate_asset_weights(cfg.asset_weights)
    th = cfg.asset_thresholds
    sales = list(sales or ())

    if metrics is None:
        return AssetScoreResult(
            score=ZERO,
            complete=False,
            components={
                "notes": ["Asset liquidation evaluation is not available."],
                "config_version": cfg.version,
            },
        )

    target = liquidity_target
    # Prefer remaining gap from metrics when target known.
    liq_points, liq_note = _band_liquidity(
        metrics.total_net_cash_raised,
        metrics.remaining_liquidity_gap,
        target,
        weights.immediate_liquidity,
        th,
    )
    book_points, book_note = _book_loss_points(metrics, weights.book_value_loss, th)
    future_points, future_note, growth_penalty = _future_net_points(
        metrics, sales, weights.future_net_contribution, th
    )
    maint_points, maint_note = _maintenance_points(sales, weights.maintenance_savings, th)
    ops_points, ops_note = _operational_points(metrics, weights.operational_importance, th)
    target_points, target_note = _target_achievement_points(
        metrics.remaining_liquidity_gap, target, weights.liquidity_target
    )

    raw = liq_points + book_points + future_points + maint_points + ops_points + target_points
    score = clamp_score(raw)
    components = {
        "config_version": cfg.version,
        "approval_status": "unapproved_provisional",
        "weights": {
            "immediate_liquidity": text_money(weights.immediate_liquidity),
            "book_value_loss": text_money(weights.book_value_loss),
            "future_net_contribution": text_money(weights.future_net_contribution),
            "maintenance_savings": text_money(weights.maintenance_savings),
            "operational_importance": text_money(weights.operational_importance),
            "liquidity_target": text_money(weights.liquidity_target),
        },
        "immediate_liquidity": {
            "points": text_money(liq_points),
            "maximum": text_money(weights.immediate_liquidity),
            "cash_raised": text_money(metrics.total_net_cash_raised),
            "note": liq_note,
        },
        "book_value_loss": {
            "points": text_money(book_points),
            "maximum": text_money(weights.book_value_loss),
            "loss": text_money(metrics.total_immediate_book_value_loss),
            "note": book_note,
        },
        "future_net_contribution": {
            "points": text_money(future_points),
            "maximum": text_money(weights.future_net_contribution),
            "annual_net_sacrificed": text_money(metrics.annual_net_contribution_sacrificed),
            "growth_penalty": text_money(growth_penalty),
            "note": future_note,
        },
        "maintenance_savings": {
            "points": text_money(maint_points),
            "maximum": text_money(weights.maintenance_savings),
            "catalog_maintenance_saved": text_money(metrics.annual_maintenance_cost_saved),
            "note": maint_note,
        },
        "operational_importance": {
            "points": text_money(ops_points),
            "maximum": text_money(weights.operational_importance),
            "operational_impact": text_money(metrics.operational_impact),
            "note": ops_note,
        },
        "liquidity_target": {
            "points": text_money(target_points),
            "maximum": text_money(weights.liquidity_target),
            "remaining_gap": None
            if metrics.remaining_liquidity_gap is None
            else text_money(metrics.remaining_liquidity_gap),
            "note": target_note,
        },
        "metrics": {
            "total_net_cash_raised": text_money(metrics.total_net_cash_raised),
            "total_immediate_book_value_loss": text_money(metrics.total_immediate_book_value_loss),
            "annual_net_contribution_sacrificed": text_money(metrics.annual_net_contribution_sacrificed),
            "annual_maintenance_cost_saved": text_money(metrics.annual_maintenance_cost_saved),
            "operational_impact": text_money(metrics.operational_impact),
            "assets_sold": metrics.assets_sold,
        },
        "notes": [
            "Provisional unapproved asset scoring.",
            "Gross sale proceeds are not treated as pure profit.",
            "Future net contribution already embeds income minus maintenance.",
        ],
    }
    return AssetScoreResult(score=score, components=components, complete=complete)
