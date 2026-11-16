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
    asset_key="dragon-reserve",
    price="170",
    book="320",
    loss="150",
    income="36",
    maintenance="46.8",
    net="-10.8",
    impact=2,
    growth="0",
) -> SaleSnapshot:
    return SaleSnapshot(
        sale_id=uuid4(),
        asset_key=asset_key,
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


def metrics_from_sales(sales, *, liquidity=money("500"), target=money("800"), horizon=2) -> EvaluationMetrics:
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


def test_asset_weights_must_sum_to_50():
    validate_asset_weights(DEFAULT_SCORING_CONFIG.asset_weights)
    assert DEFAULT_SCORING_CONFIG.asset_weights.total() == money(50)


def test_round3_weights_must_sum_to_1():
    require_round3_weights(DEFAULT_SCORING_CONFIG.round3_weights)
    with pytest.raises(ValueError):
        require_round3_weights(Round3Weights(asset_liquidation=money("0.6"), borrower_recovery=money("0.5")))


def test_loss_making_sales_earn_good_asset_score():
    sales = [
        sale(asset_key="dragon-reserve", price="170", book="320", loss="150", income="36", maintenance="46.8", net="-10.8"),
        sale(asset_key="goblin-foundry", price="160", book="270", loss="110", income="72", maintenance="81", net="-9"),
    ]
    metrics = metrics_from_sales(sales, liquidity=money("430"), target=money("800"))
    result = score_asset_liquidation(
        metrics,
        sales,
        complete=True,
        investigated_asset_ids={"dragon-reserve", "goblin-foundry"},
    )
    assert result.complete is True
    assert money(0) <= result.score <= money(50)
    assert result.score >= money("25")


def test_selling_strong_retain_assets_scores_worse_than_loss_makers():
    good = [
        sale(asset_key="dragon-reserve", price="170", book="320", loss="150", net="-10.8", income="36", maintenance="46.8"),
    ]
    bad = [
        sale(
            asset_key="grand-vault-wing",
            price="135",
            book="210",
            loss="75",
            income="108",
            maintenance="78",
            net="30",
            impact=4,
        )
    ]
    good_score = score_asset_liquidation(
        metrics_from_sales(good, liquidity=money("270")),
        good,
        complete=True,
        investigated_asset_ids={"dragon-reserve"},
    ).score
    bad_score = score_asset_liquidation(
        metrics_from_sales(bad, liquidity=money("235")),
        bad,
        complete=True,
        investigated_asset_ids={"grand-vault-wing"},
    ).score
    assert bad_score < good_score


def test_hints_do_not_auto_award_and_public_only_still_scores():
    sales = [sale(asset_key="dragon-reserve")]
    metrics = metrics_from_sales(sales, liquidity=money("270"))
    with_hints = score_asset_liquidation(
        metrics, sales, complete=True, investigated_asset_ids={"dragon-reserve"}
    )
    without = score_asset_liquidation(metrics, sales, complete=True, investigated_asset_ids=set())
    assert without.score > money(0)
    assert with_hints.components["hint_interpretation"]["hints_unlocked"] == 1
    assert without.components["hint_interpretation"]["hints_unlocked"] == 0
    # Unlock alone is not a free 10 points
    assert Decimal(with_hints.components["hint_interpretation"]["points"]) <= money(10)


def test_asset_scores_clamp_0_to_50():
    result = score_asset_liquidation(None, [], complete=False)
    assert result.score == money(0)
    assert result.complete is False


def test_settlement_adequacy_scenario_a_vs_b():
    poor, _ = settlement_adequacy_points(
        signed_total=money(10),
        immediate=money(10),
        capacity=money(90),
        recovery_benchmark=money(40),
        minimum_viable=money(20),
    )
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
        asset_score=money(40),
        asset_complete=True,
        borrower_score=None,
        borrower_complete=False,
    )
    assert combined.complete is False
    assert combined.round3_score is None
    assert combined.asset_weighted == money(40)


def test_round3_combines_asset_50_and_borrower_half():
    combined = combine_round3(
        asset_score=money(40),
        asset_complete=True,
        borrower_score=money(60),
        borrower_complete=True,
    )
    assert combined.complete is True
    assert combined.asset_weighted == money(40)
    assert combined.borrower_weighted == money(30)
    assert combined.round3_score == money(70)


def test_overall_points_include_placeholders_and_never_go_negative():
    asset = score_asset_liquidation(
        metrics_from_sales([sale()], liquidity=money("270"), target=money("800")),
        [sale()],
        complete=True,
        investigated_asset_ids={"dragon-reserve"},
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


def test_score_summary_api_requires_auth():
    app = FastAPI()
    app.include_router(router, prefix="/api/v1")
    app.include_router(admin_router, prefix="/api/v1")
    client = TestClient(app)
    assert client.get("/api/v1/round-3/score-summary").status_code in (401, 403, 422)
    assert client.get("/api/v1/admin/round-3/score-summaries").status_code in (401, 403, 422)
