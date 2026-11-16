"""Pure asset-liquidation formulas. No database and no randomness."""

from dataclasses import dataclass
from decimal import Decimal

from app.round3.engine import available_liquidity
from app.round3.liquidation_catalog import (
    FUTURE_GROWTH_MINIMUM,
    HIGH_MAINTENANCE_MINIMUM,
    INCOME_GENERATING_MINIMUM,
    OPERATIONAL_DEPENDENCY_MINIMUM,
    CatalogAsset,
    quantize,
)


ZERO = Decimal("0.0000")
INDICATOR_ORDER = (
    "Income-generating",
    "High maintenance",
    "Operational dependency",
    "Market uncertainty",
    "Future growth",
    "Existing obligations",
)
# Confidential fields stay sealed until investigation. Public finance is on the card.
HIDDEN_FIELDS = (
    "confidential_hint",
    "strategic_twist",
    "hint_prefers_sell",
    "relationship_tag",
)


@dataclass(frozen=True)
class SessionLiquidity:
    session_id: object
    state_revision: int
    turn_status: str
    unrestricted_cash: Decimal
    unallocated_round2_reserve: Decimal
    committed_liquidity: Decimal
    realized_losses: Decimal

    def available(self) -> Decimal:
        return available_liquidity(
            {
                "unrestricted_cash": self.unrestricted_cash,
                "unallocated_round2_reserve": self.unallocated_round2_reserve,
                "committed_liquidity": self.committed_liquidity,
            }
        )


@dataclass(frozen=True)
class SaleSnapshot:
    sale_id: object
    asset_key: str
    book_value: Decimal
    net_selling_price: Decimal
    immediate_loss: Decimal
    annual_income: Decimal
    annual_maintenance: Decimal
    annual_net_contribution: Decimal
    operational_impact: int
    future_growth_rate: Decimal
    idempotency_key: object


@dataclass(frozen=True)
class EvaluationMetrics:
    total_net_cash_raised: Decimal
    total_immediate_book_value_loss: Decimal
    annual_income_sacrificed: Decimal
    annual_maintenance_cost_saved: Decimal
    annual_net_contribution_sacrificed: Decimal
    horizon_years: int
    horizon_net_contribution_sacrificed: Decimal
    operational_impact: Decimal
    assets_sold: int
    remaining_liquidity_gap: Decimal | None


def text_money(value: Decimal) -> str:
    return format(quantize(value), "f")


def text_pct(value: Decimal) -> str:
    return format(quantize(value * Decimal(100)), "f")


def indicators(asset: CatalogAsset) -> list[str]:
    """Derive card labels from authored properties. Order is stable."""
    selected = {
        "Income-generating": asset.annual_income >= INCOME_GENERATING_MINIMUM,
        "High maintenance": asset.annual_maintenance >= HIGH_MAINTENANCE_MINIMUM,
        "Operational dependency": asset.operational_dependency >= OPERATIONAL_DEPENDENCY_MINIMUM,
        "Market uncertainty": asset.market_uncertainty is True,
        "Future growth": asset.future_growth_rate >= FUTURE_GROWTH_MINIMUM,
        "Existing obligations": bool(asset.obligations and asset.obligations.strip()),
    }
    return [label for label in INDICATOR_ORDER if selected[label]]


def public_card(asset: CatalogAsset, *, investigated: bool, sold: bool) -> dict:
    """All ownership and facility financials are public. Hints stay sealed."""
    return {
        "asset_id": asset.asset_id,
        "name": asset.name,
        "category": asset.category,
        "description": asset.description,
        "acquired_year": asset.acquired_year,
        "ownership_pct": text_money(asset.ownership_pct),
        "ownership_percent": text_pct(asset.ownership_pct),
        "co_owner_name": asset.co_owner_name,
        "co_owner_pct": text_money(asset.co_owner_pct),
        "co_owner_percent": text_pct(asset.co_owner_pct),
        "co_owner_role": asset.co_owner_role,
        "book_value": text_money(asset.book_value),
        "buyer_offer": text_money(asset.buyer_offer),
        "annual_facility_revenue": text_money(asset.annual_facility_revenue),
        "annual_facility_expenses": text_money(asset.annual_facility_expenses),
        "facility_operating_result": text_money(asset.facility_operating_result),
        "gringotts_annual_operating_share": text_money(asset.gringotts_annual_operating_share),
        "disposal_deduction": text_money(asset.disposal_deduction),
        "gringotts_gross_sale_proceeds": text_money(asset.gringotts_gross_sale_proceeds),
        "net_selling_price": text_money(asset.net_selling_price),
        "immediate_loss": text_money(asset.immediate_loss),
        "annual_income": text_money(asset.annual_income),
        "annual_maintenance": text_money(asset.annual_maintenance),
        "annual_net_contribution": text_money(asset.annual_net_contribution),
        "indicators": indicators(asset),
        "investigation_status": "investigated" if investigated else "locked",
        "sale_status": "sold" if sold else "available",
    }


def investigation_report(asset: CatalogAsset) -> dict:
    """Unlocks the confidential hint (one credit). Public figures are repeated for UI compat."""
    return {
        "confidential_hint": asset.confidential_hint,
        "strategic_twist": asset.strategic_twist,
        "financial_performance": {
            "annual_income": text_money(asset.annual_income),
            "annual_maintenance": text_money(asset.annual_maintenance),
            "annual_net_contribution": text_money(asset.annual_net_contribution),
            "annual_facility_revenue": text_money(asset.annual_facility_revenue),
            "annual_facility_expenses": text_money(asset.annual_facility_expenses),
            "facility_operating_result": text_money(asset.facility_operating_result),
            "gringotts_annual_operating_share": text_money(asset.gringotts_annual_operating_share),
        },
        "operational_dependency": {
            "operational_importance": asset.operational_importance,
            "consequences_of_selling": asset.consequences_of_selling,
            "existing_obligations": asset.obligations,
        },
        "future_outlook": {
            "expected_financial_direction": asset.expected_direction,
            "market_conditions": asset.market_conditions,
            "future_growth_rate": text_money(asset.future_growth_rate),
            "market_uncertainty": asset.market_uncertainty,
        },
    }


def sale_preview(asset: CatalogAsset) -> dict:
    """Server-side quote. Caller-supplied prices are never an argument."""
    return {
        "asset_id": asset.asset_id,
        "book_value": text_money(asset.book_value),
        "buyer_offer": text_money(asset.buyer_offer),
        "ownership_pct": text_money(asset.ownership_pct),
        "disposal_deduction": text_money(asset.disposal_deduction),
        "gringotts_gross_sale_proceeds": text_money(asset.gringotts_gross_sale_proceeds),
        "net_proceeds": text_money(asset.net_selling_price),
        "immediate_loss": text_money(asset.immediate_loss),
        "state_changed": False,
    }


def evaluate(
    sales: list[SaleSnapshot],
    current_liquidity: Decimal,
    target: Decimal | None,
    horizon_years: int,
) -> EvaluationMetrics:
    """Objective consequences of the sales actually made.

    Annual net contribution is Gringotts' operating share and may be negative.
    The liquidity gap is zero once current liquidity meets the target, and null
    when no target is configured. There is no artificial liquidity ceiling.
    """
    if horizon_years < 1:
        raise ValueError("Evaluation horizon must be at least 1 year.")
    cash = quantize(sum((sale.net_selling_price for sale in sales), ZERO))
    loss = quantize(sum((sale.immediate_loss for sale in sales), ZERO))
    income = quantize(sum((sale.annual_income for sale in sales), ZERO))
    maintenance = quantize(sum((sale.annual_maintenance for sale in sales), ZERO))
    net = quantize(sum((sale.annual_net_contribution for sale in sales), ZERO))
    impact = quantize(sum((Decimal(sale.operational_impact) for sale in sales), ZERO))
    gap = None if target is None else quantize(max(ZERO, quantize(target) - quantize(current_liquidity)))
    return EvaluationMetrics(
        total_net_cash_raised=cash,
        total_immediate_book_value_loss=loss,
        annual_income_sacrificed=income,
        annual_maintenance_cost_saved=maintenance,
        annual_net_contribution_sacrificed=net,
        horizon_years=horizon_years,
        horizon_net_contribution_sacrificed=quantize(net * Decimal(horizon_years)),
        operational_impact=impact,
        assets_sold=len(sales),
        remaining_liquidity_gap=gap,
    )


def metrics_payload(metrics: EvaluationMetrics, *, completed: bool) -> dict:
    gap = metrics.remaining_liquidity_gap
    return {
        "total_net_cash_raised": text_money(metrics.total_net_cash_raised),
        "total_immediate_book_value_loss": text_money(metrics.total_immediate_book_value_loss),
        "annual_income_sacrificed": text_money(metrics.annual_income_sacrificed),
        "annual_maintenance_cost_saved": text_money(metrics.annual_maintenance_cost_saved),
        "annual_net_contribution_sacrificed": text_money(metrics.annual_net_contribution_sacrificed),
        "horizon_years": metrics.horizon_years,
        "horizon_net_contribution_sacrificed": text_money(metrics.horizon_net_contribution_sacrificed),
        "operational_impact": text_money(metrics.operational_impact),
        "assets_sold": metrics.assets_sold,
        "remaining_liquidity_gap": None if gap is None else text_money(gap),
        "completed": completed,
    }
