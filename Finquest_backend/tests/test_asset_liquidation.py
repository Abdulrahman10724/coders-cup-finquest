import json
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.api.v1.asset_liquidation import get_liquidation_service
from app.core.security import AuthenticatedUser, get_current_user
from app.main import app
from app.repositories.asset_liquidation import PostgresLiquidationStore
from app.round3.asset_liquidation import LiquidationService
from app.round3.liquidation_catalog import CATALOG, money, validate_catalog
from app.round3.liquidation_rules import (
    HIDDEN_FIELDS,
    SaleSnapshot,
    evaluate,
    indicators,
    text_money,
)
from tests.asset_liquidation_memory import MemoryLiquidationDatabase, MemoryLiquidationStore


ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "supabase" / "migrations" / "20261112000100_round3_asset_liquidation.sql"
REPOSITORY = ROOT / "app" / "repositories" / "asset_liquidation.py"
TEAM = UUID("10000000-0000-4000-8000-00000000000a")
OTHER = UUID("10000000-0000-4000-8000-00000000000b")
USER = UUID("20000000-0000-4000-8000-00000000000a")
OTHER_USER = UUID("20000000-0000-4000-8000-00000000000b")
ZERO = Decimal("0.0000")

EXPECTED_INDICATORS = {
    "golden-astrolabe": [],
    "silver-bullion": [],
    "diagon-real-estate": ["Income-generating", "Future growth", "Existing obligations"],
    "dragon-egg": ["High maintenance", "Market uncertainty", "Existing obligations"],
    "flamel-crucibles": ["Income-generating", "High maintenance", "Existing obligations"],
    "ministry-bonds": ["Income-generating"],
    "phoenix-feathers": ["Market uncertainty"],
    "mine-cart-fleet": ["High maintenance", "Operational dependency", "Existing obligations"],
    "ledger-presses": ["Income-generating", "High maintenance", "Operational dependency", "Existing obligations"],
    "knockturn-warehouse": ["High maintenance", "Market uncertainty", "Existing obligations"],
}


def asset(asset_id):
    return next(item for item in CATALOG if item.asset_id == asset_id)


def bank(*teams, cash="100", reserve="0", committed="0", target=None):
    database = MemoryLiquidationDatabase()
    if target is not None:
        database.rules = replace(database.rules, liquidity_target=money(target))
    selected = teams or (TEAM,)
    services = []
    for index, team_id in enumerate(selected):
        database.add_team(
            team_id,
            unrestricted=money(cash),
            reserve=money(reserve),
            committed=money(committed),
        )
        user_id = USER if index == 0 else OTHER_USER
        services.append(LiquidationService(MemoryLiquidationStore(database, team_id, user_id)))
    return (database, services[0]) if len(services) == 1 else (database, *services)


def test_catalog_is_ten_consistent_assets_and_indicators_follow_thresholds():
    validate_catalog()
    assert [item.asset_id for item in CATALOG] == list(EXPECTED_INDICATORS)
    bullion = asset("silver-bullion")
    assert indicators(bullion) == []
    assert "Income-generating" in indicators(replace(bullion, annual_income=money("10")))
    assert "Income-generating" not in indicators(replace(bullion, annual_income=money("9.9999")))
    assert "High maintenance" in indicators(replace(bullion, annual_maintenance=money("20")))
    assert "High maintenance" not in indicators(replace(bullion, annual_maintenance=money("19.9999")))
    assert "Operational dependency" in indicators(replace(bullion, operational_dependency=4))
    assert "Operational dependency" not in indicators(replace(bullion, operational_dependency=3))
    assert "Market uncertainty" in indicators(replace(bullion, market_uncertainty=True))
    assert "Future growth" in indicators(replace(bullion, future_growth_rate=money("0.05")))
    assert "Future growth" not in indicators(replace(bullion, future_growth_rate=money("0.0499")))
    assert "Existing obligations" in indicators(replace(bullion, obligations="A registered supply contract."))
    assert "Existing obligations" not in indicators(replace(bullion, obligations="   "))
    for item in CATALOG:
        assert indicators(item) == EXPECTED_INDICATORS[item.asset_id]
        assert item.immediate_loss == item.book_value - item.net_selling_price
        assert item.annual_net_contribution == item.annual_income - item.annual_maintenance


def test_loss_and_negative_contribution_formulas_keep_their_sign():
    probe = replace(asset("silver-bullion"), book_value=money("500"), net_selling_price=money("400"))
    assert probe.immediate_loss == money("100")
    sale = SaleSnapshot(
        uuid4(), "probe", money("500"), money("400"), money("-5"),
        money("6"), money("31"), money("-25"), 1, money("-0.08"), uuid4(),
    )
    metrics = evaluate([sale], money("10"), money("80"), 2)
    assert metrics.total_immediate_book_value_loss == money("-5")
    assert metrics.annual_net_contribution_sacrificed == money("-25")
    assert metrics.horizon_net_contribution_sacrificed == money("-50")
    assert metrics.annual_income_sacrificed == money("6")
    assert metrics.annual_maintenance_cost_saved == money("31")
    assert metrics.remaining_liquidity_gap == money("70")
    assert evaluate([sale], money("100"), None, 2).remaining_liquidity_gap is None
    assert evaluate([sale], money("90"), money("80"), 2).remaining_liquidity_gap == ZERO


def test_marketplace_hides_investigation_fields_and_shows_derived_cards():
    _database, service = bank()
    payload = service.list_assets()
    assert [card["asset_id"] for card in payload["assets"]] == [item.asset_id for item in CATALOG]
    assert payload["investigation_limit"] == 5
    assert payload["investigation_credits_remaining"] == 5
    assert payload["max_sales"] == 3
    assert payload["sale_allowance_remaining"] == 3
    assert payload["minimum_sales_for_completion"] == 1
    encoded = json.dumps(payload)
    for item in CATALOG:
        card = next(entry for entry in payload["assets"] if entry["asset_id"] == item.asset_id)
        assert card["book_value"] == text_money(item.book_value)
        assert card["net_selling_price"] == text_money(item.net_selling_price)
        assert card["immediate_loss"] == text_money(item.immediate_loss)
        assert card["indicators"] == EXPECTED_INDICATORS[item.asset_id]
        assert card["investigation_status"] == "locked"
        assert card["sale_status"] == "available"
        assert set(HIDDEN_FIELDS).isdisjoint(card)
        assert item.consequences_of_selling not in encoded
        assert item.operational_importance not in encoded
    detail = service.asset_detail("ministry-bonds")
    assert "11.2000" not in json.dumps(detail)
    assert "investigation_report" not in detail
    with pytest.raises(HTTPException, match="not available") as missing:
        service.asset_detail("not-a-real-asset")
    assert missing.value.status_code == 404


def test_investigation_consumes_one_credit_reopens_free_and_rejects_the_sixth():
    _database, service = bank()
    opened = service.investigate("diagon-real-estate")
    assert opened["credit_consumed"] is True
    assert opened["investigation_credits_remaining"] == 4
    report = opened["report"]
    assert set(report) == {"financial_performance", "operational_dependency", "future_outlook"}
    assert report["financial_performance"] == {
        "annual_income": "48.0000",
        "annual_maintenance": "18.0000",
        "annual_net_contribution": "30.0000",
    }
    assert "30 days' notice" in report["operational_dependency"]["existing_obligations"]
    assert report["future_outlook"]["future_growth_rate"] == "0.0600"
    assert report["future_outlook"]["market_uncertainty"] is False
    reopened = service.investigate("diagon-real-estate")
    assert reopened["credit_consumed"] is False
    assert reopened["investigation_credits_remaining"] == 4
    assert reopened["report"] == report
    assert service.asset_detail("diagon-real-estate")["investigation_report"] == report
    assert service.liquidity()["current_liquidity"] == "100.0000"
    others = [item for item in CATALOG if item.asset_id != "diagon-real-estate"]
    for item in others[:4]:
        service.investigate(item.asset_id)
    with pytest.raises(HTTPException, match="credits are exhausted") as blocked:
        service.investigate(others[4].asset_id)
    assert blocked.value.status_code == 422
    assert service.liquidity()["assets_investigated"] == 5
    assert service.liquidity()["investigation_credits_remaining"] == 0
    assert service.investigate("diagon-real-estate")["credit_consumed"] is False
    assert service.asset_detail(others[4].asset_id)["investigation_status"] == "locked"


def test_teams_keep_separate_credits_sales_and_liquidity():
    database, first, second = bank(TEAM, OTHER, cash="100")
    for item in list(CATALOG)[:5]:
        first.investigate(item.asset_id)
    with pytest.raises(HTTPException, match="credits are exhausted"):
        first.investigate("ministry-bonds")
    opened = second.investigate("ministry-bonds")
    assert opened["credit_consumed"] is True
    assert opened["investigation_credits_remaining"] == 4
    assert second.liquidity()["assets_investigated"] == 1
    assert first.asset_detail("ministry-bonds")["investigation_status"] == "locked"
    sale = first.sell("silver-bullion", uuid4())
    assert sale["net_proceeds"] == "185.0000"
    assert sale["liquidity_credited"] is True
    assert first.liquidity()["current_liquidity"] == "285.0000"
    assert second.liquidity()["current_liquidity"] == "100.0000"
    assert second.asset_detail("silver-bullion")["sale_status"] == "available"
    assert first.asset_detail("silver-bullion")["sale_status"] == "sold"
    assert [entry["team_id"] for entry in database.ledger] == [TEAM]
    assert database.sessions[OTHER].unrestricted_cash == money("100")
    assert database.sessions[OTHER].realized_losses == ZERO


def test_preview_is_read_only_and_sale_credits_existing_liquidity_once():
    database, service = bank(cash="80", reserve="20", committed="5")
    before = database.snapshot()
    quote = service.preview("silver-bullion")
    assert quote == {
        "asset_id": "silver-bullion",
        "book_value": "200.0000",
        "net_proceeds": "185.0000",
        "immediate_loss": "15.0000",
        "state_changed": False,
    }
    assert database.snapshot() == before
    key = uuid4()
    sale = service.sell("silver-bullion", key)
    assert sale["liquidity_before"] == "95.0000"
    assert sale["liquidity_after"] == "280.0000"
    assert sale["immediate_loss"] == "15.0000"
    session = database.sessions[TEAM]
    assert session.unrestricted_cash == money("265")
    assert session.unallocated_round2_reserve == money("20")
    assert session.committed_liquidity == money("5")
    assert session.realized_losses == money("15")
    assert len(database.ledger) == 1
    assert database.ledger[0]["amount"] == money("185")
    assert database.ledger[0]["transaction_type"] == "asset_liquidation"
    assert database.ledger[0]["asset_id"] == "silver-bullion"
    assert database.ledger[0]["round_id"] == database.scenario.round_id
    replay = service.sell("silver-bullion", key)
    assert replay["idempotent_replay"] is True
    assert replay["liquidity_credited"] is False
    assert replay["sale_id"] == sale["sale_id"]
    assert service.liquidity()["current_liquidity"] == "280.0000"
    assert len(database.ledger) == 1
    with pytest.raises(HTTPException, match="already been sold") as duplicate:
        service.sell("silver-bullion", uuid4())
    assert duplicate.value.status_code == 422
    assert len(database.ledger) == 1
    with pytest.raises(HTTPException, match="different request") as mismatch:
        service.sell("phoenix-feathers", key)
    assert mismatch.value.status_code == 409


def test_unknown_asset_and_repeat_preview_of_a_sold_asset_do_not_move_cash():
    database, service = bank()
    for call in (
        lambda: service.investigate("missing-vault"),
        lambda: service.preview("missing-vault"),
        lambda: service.sell("missing-vault", uuid4()),
    ):
        with pytest.raises(HTTPException, match="not available") as missing:
            call()
        assert missing.value.status_code == 404
    assert database.ledger == []
    assert database.sessions[TEAM].unrestricted_cash == money("100")
    service.sell("silver-bullion", uuid4())
    cash = database.sessions[TEAM].unrestricted_cash
    with pytest.raises(HTTPException, match="already been sold") as blocked:
        service.preview("silver-bullion")
    assert blocked.value.status_code == 422
    assert database.sessions[TEAM].unrestricted_cash == cash
    assert len(database.ledger) == 1
    assert database.ledger[0]["amount"] == money("185")


def test_uninvestigated_asset_can_be_sold_and_the_fourth_sale_is_rejected():
    database, service = bank()
    sold = []
    for asset_id in ("silver-bullion", "golden-astrolabe", "phoenix-feathers"):
        sold.append(service.sell(asset_id, uuid4()))
    assert service.liquidity()["assets_investigated"] == 0
    assert service.liquidity()["investigation_credits_remaining"] == 5
    assert service.liquidity()["assets_sold"] == 3
    assert service.liquidity()["sale_allowance_remaining"] == 0
    expected = money("100") + money("185") + money("320") + money("140")
    assert service.liquidity()["current_liquidity"] == text_money(expected)
    with pytest.raises(HTTPException, match="sale allowance") as blocked:
        service.sell("dragon-egg", uuid4())
    assert blocked.value.status_code == 422
    assert service.liquidity()["current_liquidity"] == text_money(expected)
    assert len(database.ledger) == 3
    assert sold[0]["assets_sold"] == 1


def test_failed_credit_rolls_back_sale_status_and_liquidity():
    database, service = bank()
    database.fail_credit = True
    before = database.snapshot()
    with pytest.raises(RuntimeError, match="simulated ledger failure"):
        service.sell("knockturn-warehouse", uuid4())
    assert database.snapshot() == before
    assert database.sessions[TEAM].unrestricted_cash == money("100")
    assert database.ledger == []
    database.fail_credit = False
    service.sell("knockturn-warehouse", uuid4())
    assert database.sessions[TEAM].unrestricted_cash == money("250")
    assert len(database.ledger) == 1


def test_concurrent_requests_cannot_create_duplicate_sales_or_credits():
    database, service = bank()

    def attempt(key):
        try:
            result = service.sell("silver-bullion", key)
            return ("ok", result["sale_id"], result["idempotent_replay"], result["liquidity_credited"])
        except HTTPException as exc:
            return ("err", exc.status_code)

    with ThreadPoolExecutor(max_workers=8) as pool:
        distinct = list(pool.map(lambda _index: attempt(uuid4()), range(8)))
    assert sum(item[0] == "ok" for item in distinct) == 1
    assert sum(item[0] == "err" and item[1] == 422 for item in distinct) == 7
    assert database.sessions[TEAM].unrestricted_cash == money("285")
    assert len(database.ledger) == 1

    database.sessions[TEAM] = replace(database.sessions[TEAM], unrestricted_cash=money("100"), realized_losses=ZERO)
    database.sales.clear()
    database.states.clear()
    database.ledger.clear()
    database.evaluations.clear()
    shared = uuid4()
    with ThreadPoolExecutor(max_workers=8) as pool:
        repeated = list(pool.map(lambda _index: attempt(shared), range(8)))
    assert all(item[0] == "ok" for item in repeated)
    assert sum(item[3] for item in repeated) == 1
    assert len({item[1] for item in repeated}) == 1
    assert database.sessions[TEAM].unrestricted_cash == money("285")
    assert len(database.ledger) == 1


def test_evaluation_uses_sale_snapshots_and_ignores_investigation_choices():
    database, first, second = bank(TEAM, OTHER, cash="100", target="400")
    first.investigate("diagon-real-estate")
    second.investigate("mine-cart-fleet")
    first.sell("knockturn-warehouse", uuid4())
    second.sell("knockturn-warehouse", uuid4())
    left = first.evaluation()
    right = second.evaluation()
    assert left["completed"] is False
    assert left["scoring_status"] in ("pending_approval", "provisional_unapproved", "pending_completion")
    assert "score" not in left
    for field in (
        "total_net_cash_raised", "total_immediate_book_value_loss", "annual_income_sacrificed",
        "annual_maintenance_cost_saved", "annual_net_contribution_sacrificed",
        "horizon_years", "horizon_net_contribution_sacrificed", "operational_impact",
        "assets_sold", "remaining_liquidity_gap",
    ):
        assert left[field] == right[field]
    assert left["total_net_cash_raised"] == "150.0000"
    assert left["total_immediate_book_value_loss"] == "40.0000"
    assert left["annual_income_sacrificed"] == "6.0000"
    assert left["annual_maintenance_cost_saved"] == "31.0000"
    assert left["annual_net_contribution_sacrificed"] == "-25.0000"
    assert left["horizon_years"] == 2
    assert left["horizon_net_contribution_sacrificed"] == "-50.0000"
    assert left["operational_impact"] == "1.0000"
    assert left["assets_sold"] == 1
    assert left["remaining_liquidity_gap"] == "150.0000"
    warehouse = next(item for item in database.assets if item.asset_id == "knockturn-warehouse")
    database.assets[database.assets.index(warehouse)] = replace(
        warehouse, annual_income=money("999"), book_value=money("1"), net_selling_price=money("1"),
    )
    preserved = first.evaluation()
    assert preserved["annual_income_sacrificed"] == "6.0000"
    assert preserved["total_net_cash_raised"] == "150.0000"
    assert preserved["total_immediate_book_value_loss"] == "40.0000"
    database.sessions[TEAM] = replace(database.sessions[TEAM], unrestricted_cash=database.sessions[TEAM].unrestricted_cash + money("10"))
    moved = first.evaluation()
    assert moved["annual_net_contribution_sacrificed"] == "-25.0000"
    assert moved["remaining_liquidity_gap"] == "140.0000"
    stored = database.evaluations[(TEAM, database.scenario.scenario_id)]["metrics"]
    assert stored.annual_income_sacrificed == money("6")
    assert stored.remaining_liquidity_gap == money("150")


def test_completion_requires_one_sale_then_freezes_the_team():
    database, service = bank()
    with pytest.raises(HTTPException, match="at least 1 asset") as early:
        service.complete()
    assert early.value.status_code == 422
    service.sell("dragon-egg", uuid4())
    done = service.complete()
    assert done["completed"] is True
    assert done["idempotent_replay"] is False
    assert done["annual_net_contribution_sacrificed"] == "-36.0000"
    assert done["horizon_net_contribution_sacrificed"] == "-72.0000"
    assert done["annual_maintenance_cost_saved"] == "36.0000"
    replay = service.complete()
    assert replay["idempotent_replay"] is True
    assert replay["total_net_cash_raised"] == done["total_net_cash_raised"]
    with pytest.raises(HTTPException, match="already complete"):
        service.sell("silver-bullion", uuid4())
    with pytest.raises(HTTPException, match="already complete"):
        service.investigate("silver-bullion")
    assert len(database.ledger) == 1
    assert service.evaluation()["assets_sold"] == 1


def test_closed_subround_finalized_session_inactive_asset_and_missing_round_are_rejected():
    database, service = bank()
    database.rules = replace(database.rules, status="closed")
    assert service.list_assets()["subround_status"] == "closed"
    assert len(service.list_assets()["assets"]) == 10
    for call in (
        lambda: service.investigate("silver-bullion"),
        lambda: service.preview("silver-bullion"),
        lambda: service.sell("silver-bullion", uuid4()),
        lambda: service.complete(),
    ):
        with pytest.raises(HTTPException, match="closed") as rejected:
            call()
        assert rejected.value.status_code == 422
    database.rules = replace(database.rules, status="open")
    database.sessions[TEAM] = replace(database.sessions[TEAM], turn_status="finalized")
    with pytest.raises(HTTPException, match="finalized") as finalized:
        service.sell("silver-bullion", uuid4())
    assert finalized.value.status_code == 422
    assert service.liquidity()["current_liquidity"] == "100.0000"
    database.sessions[TEAM] = replace(database.sessions[TEAM], turn_status="open")
    inactive = replace(asset("silver-bullion"), asset_id="sealed-vault", name="Sealed Vault", active=False, sort_order=11)
    database.assets.append(inactive)
    assert "sealed-vault" not in {card["asset_id"] for card in service.list_assets()["assets"]}
    with pytest.raises(HTTPException, match="not available") as hidden:
        service.asset_detail("sealed-vault")
    assert hidden.value.status_code == 404
    for call in (lambda: service.investigate("sealed-vault"), lambda: service.sell("sealed-vault", uuid4())):
        with pytest.raises(HTTPException, match="not available") as rejected:
            call()
        assert rejected.value.status_code == 422
    database.released = False
    with pytest.raises(HTTPException, match="has not been released") as closed_round:
        service.list_assets()
    assert closed_round.value.status_code == 403
    database.released = True
    del database.sessions[TEAM]
    with pytest.raises(HTTPException, match="has not been initialized") as missing:
        service.sell("silver-bullion", uuid4())
    assert missing.value.status_code == 404


def test_migration_seed_matches_catalog_and_database_guards_exist():
    sql = MIGRATION.read_text(encoding="utf-8")
    folded = sql.lower()
    assert folded.count("insert into public.round3_liquidation_assets") == 10
    assert "unique (team_id, asset_id)" in folded
    assert "unique (team_id, idempotency_key)" in folded
    assert "enable row level security" in folded
    assert "revoke all on public.round3_liquidation_catalogs" in folded
    assert "round3_asset_sale_immutable" in folded
    assert "a sold asset cannot be restored" in folded
    assert "'round-3-crisis-test', 'open', null, 2, 5, 3, 1" in folded
    for item in CATALOG:
        assert f"{item.book_value}, {item.net_selling_price}, {item.annual_income}, {item.annual_maintenance}" in sql
        assert f"{item.future_growth_rate}, {str(item.market_uncertainty).lower()}, {str(item.active).lower()}, {item.sort_order}" in sql
        if item.obligations is None:
            assert item.consequences_of_selling.replace("'", "''") + "', null," in sql
        else:
            assert item.obligations.replace("'", "''") in sql
    repository = REPOSITORY.read_text(encoding="utf-8")
    for token in (
        "with self.connection.transaction()",
        "pg_advisory_xact_lock",
        "for update of sess, st",
        "unrestricted_cash = unrestricted_cash +",
        "asset_liquidation",
        "round3_financial_ledger_entries",
        "team_members",
    ):
        assert token in repository
    verifier = (ROOT / "supabase" / "tests" / "verify-schema.sql").read_text(encoding="utf-8").lower()
    for name in ("round3_liquidation_assets", "round3_asset_sales", "round3_asset_sale_immutable", "round3_asset_state_no_restore"):
        assert name in verifier


def test_postgres_store_resolves_only_the_authenticated_team():
    class Result:
        def __init__(self, row):
            self.row = row
        def fetchone(self):
            return self.row

    class Connection:
        def __init__(self, row):
            self.row = row
            self.params = None
        def execute(self, _query, params=None):
            self.params = params
            return Result(self.row)

    user = AuthenticatedUser(id=USER, email=None)
    found = Connection({"team_id": TEAM})
    assert PostgresLiquidationStore(found, user).team_id() == TEAM
    assert found.params == (USER,)
    missing = Connection(None)
    with pytest.raises(HTTPException, match="not assigned") as denied:
        PostgresLiquidationStore(missing, user).team_id()
    assert denied.value.status_code == 403


def test_asset_liquidation_routes_reject_anonymous_callers_and_client_prices():
    client = TestClient(app)
    sell_body = {"idempotency_key": str(uuid4()), "offered_price": "1.00", "book_value": "9999"}
    routes = (
        ("get", "/api/v1/round-3/assets", None),
        ("get", "/api/v1/round-3/assets/evaluation", None),
        ("post", "/api/v1/round-3/assets/complete", None),
        ("get", "/api/v1/round-3/assets/silver-bullion", None),
        ("post", "/api/v1/round-3/assets/silver-bullion/investigate", None),
        ("post", "/api/v1/round-3/assets/silver-bullion/sale-preview", {"offered_price": "1.00"}),
        ("post", "/api/v1/round-3/assets/silver-bullion/sell", sell_body),
        ("get", "/api/v1/round-3/liquidity", None),
    )
    for method, path, body in routes:
        response = client.request(method, path, json=body) if body is not None else client.request(method, path)
        assert response.status_code == 401, path

    database, service = bank()
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=USER, email="unit@example.com")
    app.dependency_overrides[get_liquidation_service] = lambda: service
    try:
        rejected = client.post(
            "/api/v1/round-3/assets/silver-bullion/sell",
            json={"idempotency_key": str(uuid4()), "team_id": str(OTHER)},
        )
        preview = client.post(
            "/api/v1/round-3/assets/silver-bullion/sale-preview",
            json={"offered_price": "1.00", "book_value": "9999"},
        )
        sale = client.post("/api/v1/round-3/assets/silver-bullion/sell", json=sell_body)
        liquidity = client.get("/api/v1/round-3/liquidity")
        marketplace = client.get("/api/v1/round-3/assets")
    finally:
        app.dependency_overrides.clear()
    assert rejected.status_code == 422
    assert preview.status_code == 200
    assert preview.json()["net_proceeds"] == "185.0000"
    assert preview.json()["state_changed"] is False
    assert sale.status_code == 200
    assert sale.json()["net_proceeds"] == "185.0000"
    assert sale.json()["immediate_loss"] == "15.0000"
    assert sale.json()["book_value"] == "200.0000"
    assert liquidity.json()["current_liquidity"] == "285.0000"
    assert len(database.ledger) == 1
    assert database.ledger[0]["amount"] == money("185")
    encoded = json.dumps(marketplace.json())
    assert "11.2000" not in encoded
    assert asset("ministry-bonds").consequences_of_selling not in encoded
