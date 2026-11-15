"""Asset Liquidation scoring out of 50.

Components:
- selection_quality (25): financially sensible sell/retain decisions
- financial_value_preservation (15): proceeds, book vs sale, operating share
- hint_interpretation (10): decisions reflect unlocked confidential evidence

Unlocking hints never awards points by itself. No single perfect sale set is hardcoded.
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Iterable

from app.round3.liquidation_catalog import CATALOG, CatalogAsset, catalog_by_id
from app.round3.liquidation_rules import EvaluationMetrics, SaleSnapshot, text_money
from app.round3.scoring.scoring_config import (
    DEFAULT_SCORING_CONFIG,
    ScoringConfig,
    clamp_asset_score,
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
            "scoring_status": "asset_v2_out_of_50",
            "maximum": "50.0000",
        }


def _sell_affinity(asset: CatalogAsset, thresholds) -> Decimal:
    """Positive = selling is more defensible; negative = retaining is preferred.

    Black Lake / uncertain growth assets return near zero (either choice OK).
    """
    if asset.relationship_tag == "future_growth_uncertain" or asset.hint_prefers_sell is None:
        return ZERO
    net = asset.annual_net_contribution
    if net <= thresholds.loss_maker_net_ceiling:
        score = d("0.85")
    elif net >= thresholds.strong_retain_net_floor:
        score = d("-0.85")
    else:
        score = d("-0.25") if net > ZERO else d("0.35")
    if asset.relationship_tag in {"borrower_recovery", "customer_deposits", "banking_core"}:
        score = min(score, d("-0.70"))
    if asset.operational_impact >= 4 and net > ZERO:
        score = min(score, d("-0.75"))
    return score


def _decision_mark(affinity: Decimal, sold: bool) -> Decimal:
    """1.0 = fully defensible, 0.0 = clearly contrary."""
    if abs(affinity) <= d("0.20"):
        return d("1.0")
    aligned = (affinity > ZERO and sold) or (affinity < ZERO and not sold)
    if aligned:
        return d("1.0")
    # Mild contradiction still earns partial credit (uncertain evidence).
    if abs(affinity) <= d("0.45"):
        return d("0.55")
    return d("0.15")


def _selection_points(
    sales: list[SaleSnapshot],
    catalog: dict[str, CatalogAsset],
    weight: Decimal,
    thresholds,
) -> tuple[Decimal, str, list[dict[str, Any]]]:
    sold_keys = {sale.asset_key for sale in sales}
    if not sold_keys:
        return ZERO, "No assets sold.", []

    # Completion band: selling 1–3 is required; do not reward dumping the three highest nets only.
    details: list[dict[str, Any]] = []
    marks: list[Decimal] = []
    for asset in catalog.values():
        if not asset.active:
            continue
        affinity = _sell_affinity(asset, thresholds)
        sold = asset.asset_id in sold_keys
        # Focus evaluation on sold assets and on strongly retain-preferred assets that were sold.
        if not sold and affinity > d("-0.50"):
            continue
        mark = _decision_mark(affinity, sold)
        marks.append(mark)
        details.append(
            {
                "asset_id": asset.asset_id,
                "sold": sold,
                "affinity": text_money(affinity),
                "mark": text_money(mark),
            }
        )

    if not marks:
        avg = d("0.5")
    else:
        avg = sum(marks, ZERO) / Decimal(len(marks))

    # Penalize maximizing cash alone: if all three sold are the top-3 net proceeds and include
    # strong retain assets, trim the average.
    by_net = sorted(catalog.values(), key=lambda a: a.net_selling_price, reverse=True)
    top3 = {a.asset_id for a in by_net[:3]}
    if sold_keys == top3:
        retain_sold = [
            catalog[k]
            for k in sold_keys
            if catalog[k].annual_net_contribution >= thresholds.strong_retain_net_floor
        ]
        if retain_sold:
            avg = avg * d("0.75")

    points = clamp_asset_score(weight * avg)
    note = f"Average decision mark {text_money(avg)} across {len(marks)} evaluated assets."
    return min(weight, points), note, details


def _value_preservation_points(
    metrics: EvaluationMetrics,
    sales: list[SaleSnapshot],
    weight: Decimal,
    thresholds,
) -> tuple[Decimal, str]:
    if not sales:
        return ZERO, "No sales to evaluate financial preservation."

    cash = metrics.total_net_cash_raised
    loss = metrics.total_immediate_book_value_loss
    book_proxy = cash + loss
    if book_proxy <= ZERO:
        book_ratio = ZERO
        book_pts = weight * d("0.35")
        book_note = "Unable to form a book-loss ratio."
    else:
        book_ratio = loss / book_proxy if loss > ZERO else ZERO
        if book_ratio <= thresholds.book_loss_ratio_excellent:
            book_pts = weight * d("0.55")
            book_note = f"Book-loss ratio {text_money(book_ratio)} is excellent."
        elif book_ratio <= thresholds.book_loss_ratio_acceptable:
            book_pts = weight * d("0.40")
            book_note = f"Book-loss ratio {text_money(book_ratio)} is acceptable."
        elif book_ratio <= thresholds.book_loss_ratio_poor:
            book_pts = weight * d("0.20")
            book_note = f"Book-loss ratio {text_money(book_ratio)} is poor."
        else:
            book_pts = ZERO
            book_note = f"Book-loss ratio {text_money(book_ratio)} exceeds the poor band."

    annual = metrics.annual_net_contribution_sacrificed
    operating_pts = weight * d("0.45")
    if annual > ZERO:
        penalty = min(operating_pts, annual * thresholds.positive_net_penalty_per_g)
        operating_pts = operating_pts - penalty
        op_note = f"Sacrificed positive annual operating share {text_money(annual)} G."
    elif annual < ZERO:
        reward = min(operating_pts * d("0.5"), (-annual) * thresholds.negative_net_reward_per_g)
        operating_pts = min(weight * d("0.45"), (operating_pts * d("0.55")) + reward)
        op_note = f"Disposed of negative annual operating share {text_money(annual)} G."
    else:
        op_note = "No annual operating share sacrificed."

    points = clamp_asset_score(book_pts + operating_pts)
    return min(weight, points), f"{book_note} {op_note}"


def _hint_points(
    sales: list[SaleSnapshot],
    investigated: set[str],
    catalog: dict[str, CatalogAsset],
    weight: Decimal,
    thresholds,
) -> tuple[Decimal, str, list[dict[str, Any]]]:
    sold_keys = {sale.asset_key for sale in sales}
    details: list[dict[str, Any]] = []

    # Public-info baseline: teams that unlock nothing can still earn up to the public-only cap.
    public_marks: list[Decimal] = []
    for asset_id in sold_keys:
        asset = catalog.get(asset_id)
        if asset is None:
            continue
        affinity = _sell_affinity(asset, thresholds)
        public_marks.append(_decision_mark(affinity, True))
    if public_marks:
        public_avg = sum(public_marks, ZERO) / Decimal(len(public_marks))
    else:
        public_avg = ZERO
    public_points = min(thresholds.public_only_hint_cap, weight * public_avg)

    if not investigated:
        return (
            clamp_asset_score(public_points),
            "No hints unlocked; scored from public information only.",
            details,
        )

    hint_marks: list[Decimal] = []
    for asset_id in investigated:
        asset = catalog.get(asset_id)
        if asset is None:
            continue
        sold = asset_id in sold_keys
        prefers = asset.hint_prefers_sell
        if prefers is None:
            mark = d("1.0")
            rationale = "Hint leaves sell/retain uncertain; either decision accepted."
        elif prefers and sold:
            mark = d("1.0")
            rationale = "Hint favoured disposal and the asset was sold."
        elif prefers and not sold:
            mark = d("0.35")
            rationale = "Hint favoured disposal but the asset was retained."
        elif (not prefers) and (not sold):
            mark = d("1.0")
            rationale = "Hint favoured retention and the asset was kept."
        else:
            mark = d("0.25")
            rationale = "Hint favoured retention but the asset was sold."
        hint_marks.append(mark)
        details.append({"asset_id": asset_id, "sold": sold, "mark": text_money(mark), "note": rationale})

    # Unlocking more hints never auto-awards; only interpretation quality counts.
    hint_avg = sum(hint_marks, ZERO) / Decimal(len(hint_marks)) if hint_marks else ZERO
    interpreted = weight * hint_avg
    # Blend: investigated teams use interpretation score; still at least public floor.
    points = max(public_points * d("0.5"), interpreted)
    points = min(weight, points)
    note = (
        f"Interpreted {len(hint_marks)} unlocked hint(s) at average mark {text_money(hint_avg)}. "
        "Hint unlocks themselves award no points."
    )
    return clamp_asset_score(points), note, details


def score_asset_liquidation(
    metrics: EvaluationMetrics | None,
    sales: list[SaleSnapshot] | None = None,
    *,
    complete: bool,
    liquidity_target: Decimal | None = None,
    config: ScoringConfig | None = None,
    investigated_asset_ids: Iterable[str] | None = None,
    catalog_assets: Iterable[CatalogAsset] | None = None,
) -> AssetScoreResult:
    """Calculate asset score out of 50 from evaluation metrics and decisions."""
    del liquidity_target  # Liquidity is a gameplay objective, not a direct score driver.
    cfg = config or DEFAULT_SCORING_CONFIG
    weights = validate_asset_weights(cfg.asset_weights)
    th = cfg.asset_thresholds
    sales = list(sales or ())
    investigated = set(investigated_asset_ids or ())
    catalog = catalog_by_id() if catalog_assets is None else {a.asset_id: a for a in catalog_assets}

    if metrics is None:
        return AssetScoreResult(
            score=ZERO,
            complete=False,
            components={
                "notes": ["Asset liquidation evaluation is not available."],
                "config_version": cfg.version,
                "maximum": "50.0000",
            },
        )

    selection, selection_note, selection_details = _selection_points(
        sales, catalog, weights.selection_quality, th
    )
    value_pts, value_note = _value_preservation_points(metrics, sales, weights.financial_value_preservation, th)
    hint_pts, hint_note, hint_details = _hint_points(
        sales, investigated, catalog, weights.hint_interpretation, th
    )

    raw = selection + value_pts + hint_pts
    score = clamp_asset_score(raw)
    components = {
        "config_version": cfg.version,
        "approval_status": "spec_aligned_v2",
        "maximum": "50.0000",
        "weights": {
            "selection_quality": text_money(weights.selection_quality),
            "financial_value_preservation": text_money(weights.financial_value_preservation),
            "hint_interpretation": text_money(weights.hint_interpretation),
        },
        "selection_quality": {
            "points": text_money(selection),
            "maximum": text_money(weights.selection_quality),
            "note": selection_note,
            "details": selection_details,
        },
        "financial_value_preservation": {
            "points": text_money(value_pts),
            "maximum": text_money(weights.financial_value_preservation),
            "note": value_note,
        },
        "hint_interpretation": {
            "points": text_money(hint_pts),
            "maximum": text_money(weights.hint_interpretation),
            "hints_unlocked": len(investigated),
            "note": hint_note,
            "details": hint_details,
        },
        "metrics": {
            "total_net_cash_raised": text_money(metrics.total_net_cash_raised),
            "total_immediate_book_value_loss": text_money(metrics.total_immediate_book_value_loss),
            "annual_net_contribution_sacrificed": text_money(metrics.annual_net_contribution_sacrificed),
            "assets_sold": metrics.assets_sold,
        },
        "notes": [
            "Asset decisions score out of 50.",
            "Liquidity target is a gameplay objective, not a direct scoring reward.",
            "Unlocking hints does not automatically award points.",
            "No single perfect three-asset combination is hardcoded.",
        ],
    }
    return AssetScoreResult(score=score, components=components, complete=complete)
