"""Unit tests for Round 3 unified scoring. No Postgres required."""

from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.round3_scoring import admin_router, router
from app.round3.liquidation_rules import EvaluationMetrics, SaleSnapshot
from app.round3.scoring.asset_scoring import score_asset_liquidation
from app.round3.scoring.borrower_aggregation import BorrowerScoreRow, aggregate_borrower_scores
from app.round3.scoring.round3_aggregation import combine_round3
from app.round3.scoring.score_summary import PreviousRoundPoints, build_score_summary
from app.round3.scoring.scoring_config import (
    DEFAULT_SCORING_CONFIG,
    Round3Weights,
    require_round3_weights,
    validate_asset_weights,
)
from app.round3.scoring.settlement_adequacy import settlement_adequacy_points


def money(value) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.0001"))


def sale(
    *,
    price="100",
    book="100",
    loss="0",
    income="0",
    maintenance="10",
    net="-10",
    impact=1,
    growth="0",
) -> SaleSnapshot:
    return SaleSnapshot(
        sale_id=uuid4(),
        asset_key="asset",
        book_value=money(book),
        net_selling_price=money(price),
        immediate_loss=money(loss),
        annual_income=money(income),
        annual_maintenance=money(maintenance),
        annual_net_contribution=money(net),
        operational_impact=impact,
        future_growth_rate=money(growth),
        idempotency_key=uuid4(),
    )


def metrics_from_sales(sales, *, liquidity=money("500"), target=money("400"), horizon=2) -> EvaluationMetrics:
    cash = sum((s.net_selling_price for s in sales), money(0))
    loss = sum((s.immediate_loss for s in sales), money(0))
    income = sum((s.annual_income for s in sales), money(0))
    maint = sum((s.annual_maintenance for s in sales), money(0))
    net = sum((s.annual_net_contribution for s in sales), money(0))
    impact = sum((Decimal(s.operational_impact) for s in sales), money(0))
    gap = max(money(0), target - liquidity) if target is not None else None
    return EvaluationMetrics(
        total_net_cash_raised=cash,
        total_immediate_book_value_loss=loss,
        annual_income_sacrificed=income,
        annual_maintenance_cost_saved=maint,
        annual_net_contribution_sacrificed=net,
        horizon_years=horizon,
        horizon_net_contribution_sacrificed=net * Decimal(horizon),
        operational_impact=impact,
        assets_sold=len(sales),
        remaining_liquidity_gap=gap,
    )


def test_asset_weights_must_sum_to_100():
    validate_asset_weights(DEFAULT_SCORING_CONFIG.asset_weights)


def test_round3_weights_must_sum_to_1():
    require_round3_weights(DEFAULT_SCORING_CONFIG.round3_weights)
    with pytest.raises(ValueError):
        require_round3_weights(Round3Weights(asset_liquidation=money("0.6"), borrower_recovery=money("0.5")))


def test_strong_cost_centre_sale_earns_good_score():
    sales = [sale(price="320", book="380", loss="60", income="0", maintenance="12", net="-12", impact=1)]
    metrics = metrics_from_sales(sales, liquidity=money("820"), target=money("400"))
    result = score_asset_liquidation(metrics, sales, complete=True, liquidity_target=money("400"))
    assert result.complete is True
    assert money(0) <= result.score <= money(100)
    assert result.score >= money("70")


def test_selling_profitable_critical_asset_is_penalized():
    good = [sale(price="185", book="200", loss="15", income="0", maintenance="2", net="-2", impact=1)]
    bad = [
        sale(
            price="500",
            book="600",
            loss="100",
            income="80",
            maintenance="10",
            net="70",
            impact=5,
            growth="0.08",
        )
    ]
    good_score = score_asset_liquidation(
        metrics_from_sales(good, liquidity=money("585"), target=money("400")),
        good,
        complete=True,
        liquidity_target=money("400"),
    ).score
    bad_score = score_asset_liquidation(
        metrics_from_sales(bad, liquidity=money("900"), target=money("400")),
        bad,
        complete=True,
        liquidity_target=money("400"),
    ).score
    assert bad_score < good_score
    assert bad_score < money("60")


def test_book_loss_and_future_net_not_double_counted_in_components():
    sales = [sale(price="360", book="450", loss="90", income="48", maintenance="18", net="30", impact=2, growth="0.06")]
    result = score_asset_liquidation(
        metrics_from_sales(sales, liquidity=money("760"), target=money("400")),
        sales,
        complete=True,
        liquidity_target=money("400"),
    )
    comps = result.components
    assert "future_net_contribution" in comps
    assert "maintenance_savings" in comps
    # Cost-centre maintenance credit should be zero for income-generating asset.
    assert comps["maintenance_savings"]["points"] == "0.0000"
    assert money(0) <= result.score <= money(100)


def test_scores_clamp_0_to_100():
    result = score_asset_liquidation(None, [], complete=False)
    assert result.score == money(0)
    assert result.complete is False


def test_settlement_adequacy_scenario_a_vs_b():
    # Scenario A: 10G vs 90G capacity — poor.
    poor, _ = settlement_adequacy_points(
        signed_total=money(10),
        immediate=money(10),
        capacity=money(90),
        recovery_benchmark=money(40),
        minimum_viable=money(20),
    )
    # Scenario B: 10G vs 10G capacity — strong.
    strong, _ = settlement_adequacy_points(
        signed_total=money(10),
        immediate=money(10),
        capacity=money(10),
        recovery_benchmark=money(10),
        minimum_viable=money(8),
    )
    assert poor < strong
    assert poor == money(0)
    assert strong == money(15)


def test_borrower_aggregation_requires_all_assigned():
    rows = [
        BorrowerScoreRow("a", "A", money(80), narrative_ending="positive", collected_cash=money(10), committed_recovery=money(20)),
        BorrowerScoreRow("b", "B", money(60), narrative_ending="neutral", collected_cash=money(5), committed_recovery=money(10)),
        BorrowerScoreRow("c", "C", None, status="in_conversation"),
    ]
    result = aggregate_borrower_scores(rows)
    assert result.complete is False
    assert result.aggregate_score is None
    assert result.breakdown["provisional_scored_average"] == "70.0000"


def test_borrower_aggregation_average_of_six():
    rows = [
        BorrowerScoreRow(f"b{i}", f"B{i}", money(score), narrative_ending="neutral", collected_cash=money(1), committed_recovery=money(2))
        for i, score in enumerate([90, 80, 70, 60, 50, 40])
    ]
    result = aggregate_borrower_scores(rows)
    assert result.complete is True
    assert result.aggregate_score == money(65)


def test_organizer_assigned_fewer_than_six():
    rows = [
        BorrowerScoreRow("a", "A", money(70)),
        BorrowerScoreRow("b", "B", money(80)),
    ]
    result = aggregate_borrower_scores(rows, expected_assigned=2)
    assert result.complete is True
    assert result.aggregate_score == money(75)


def test_incomplete_tracks_block_final_round3():
    combined = combine_round3(
        asset_score=money(80),
        asset_complete=True,
        borrower_score=None,
        borrower_complete=False,
    )
    assert combined.complete is False
    assert combined.round3_score is None
    assert combined.asset_weighted == money(40)


def test_round3_equal_weights_out_of_100():
    combined = combine_round3(
        asset_score=money(80),
        asset_complete=True,
        borrower_score=money(60),
        borrower_complete=True,
    )
    assert combined.complete is True
    assert combined.round3_score == money(70)
    assert combined.asset_weighted == money(40)
    assert combined.borrower_weighted == money(30)


def test_overall_points_include_placeholders_and_never_go_negative():
    asset = score_asset_liquidation(
        metrics_from_sales([sale()], liquidity=money("500"), target=money("400")),
        [sale()],
        complete=True,
        liquidity_target=money("400"),
    )
    borrower = aggregate_borrower_scores(
        [BorrowerScoreRow("a", "A", money(50), narrative_ending="negative")]
    )
    round3 = combine_round3(
        asset_score=asset.score,
        asset_complete=True,
        borrower_score=borrower.aggregate_score,
        borrower_complete=True,
    )
    summary = build_score_summary(
        round1=PreviousRoundPoints(1, money(100), True, "organizer_placeholder"),
        round2=PreviousRoundPoints(2, money(200), True, "organizer_placeholder"),
        asset=asset,
        borrower=borrower,
        round3=round3,
    )
    assert summary.overall_points == money(100) + money(200) + round3.round3_score
    assert summary.overall_points >= money(0)
    assert summary.round1.is_placeholder is True


def test_positive_ending_does_not_auto_high_score_and_negative_not_negative_points():
    # Adequacy and recovery drive the score, not the ending label.
    low = BorrowerScoreRow("a", "A", money(12), narrative_ending="positive")
    high = BorrowerScoreRow("b", "B", money(88), narrative_ending="negative")
    agg = aggregate_borrower_scores([low, high], expected_assigned=2)
    assert agg.aggregate_score == money(50)
    round3 = combine_round3(
        asset_score=money(40),
        asset_complete=True,
        borrower_score=agg.aggregate_score,
        borrower_complete=True,
    )
    summary = build_score_summary(
        round1=PreviousRoundPoints(1, money(0), True, "missing"),
        round2=PreviousRoundPoints(2, money(0), True, "missing"),
        asset=score_asset_liquidation(None, [], complete=True),
        borrower=agg,
        round3=round3,
    )
    assert summary.overall_points >= money(0)


def test_score_summary_api_requires_auth():
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    app.include_router(admin_router, prefix="/api/v1")
    client = TestClient(app)
    assert client.get("/api/v1/round-3/score-summary").status_code in (401, 403, 422)
    assert client.get("/api/v1/admin/round-3/score-summaries").status_code in (401, 403, 422)
    assert client.put("/api/v1/admin/round-3/placeholder-points", json={}).status_code in (401, 403, 422)
