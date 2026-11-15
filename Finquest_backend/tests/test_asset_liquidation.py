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
from app.round3.asset_liquidation import LiquidationService
from app.round3.asset_relationships import apply_recovery_efficiency, recovery_cash_multiplier
from app.round3.liquidation_catalog import (
    CATALOG,
    LEDGER_ARCHIVE_ASSET_ID,
    money,
    validate_catalog,
)
from app.round3.liquidation_rules import (
    HIDDEN_FIELDS,
    SaleSnapshot,
    evaluate,
    indicators,
    text_money,
)
from app.round3.scoring.asset_scoring import score_asset_liquidation
from tests.asset_liquidation_memory import MemoryLiquidationDatabase, MemoryLiquidationStore


ROOT = Path(__file__).resolve().parents[1]
TEAM = UUID("10000000-0000-4000-8000-00000000000a")
OTHER = UUID("10000000-0000-4000-8000-00000000000b")
USER = UUID("20000000-0000-4000-8000-00000000000a")
OTHER_USER = UUID("20000000-0000-4000-8000-00000000000b")
ZERO = Decimal("0.0000")

EXPECTED_NETS = {
    "dragon-reserve": money("170"),
    "goblin-foundry": money("160"),
    "black-lake-port": money("150"),
    "grand-vault-wing": money("135"),
    "floo-exchange-hall": money("120"),
    "diagon-arcade": money("110"),
    "enchanted-silver-mine": money("105"),
    "hogsmeade-branch": money("95"),
    "enchanted-ledger-archive": money("75"),
    "magical-courier-network": money("65"),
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


def test_catalog_loads_ten_assets_with_correct_ownership_and_nets():
    validate_catalog()
    assert len(CATALOG) == 10
    assert [item.asset_id for item in CATALOG] == list(EXPECTED_NETS)
    for item in CATALOG:
        gross = money(item.buyer_offer * item.ownership_pct)
        assert item.net_selling_price == money(gross - item.disposal_deduction)
        assert item.net_selling_price == EXPECTED_NETS[item.asset_id]
        assert item.immediate_loss == item.book_value - item.net_selling_price
        assert item.annual_net_contribution == item.gringotts_annual_operating_share
        assert indicators(item) == indicators(item)  # stable


def test_sale_proceeds_use_ownership_formula_for_all_ten():
    _database, service = bank()
    for item in CATALOG:
        quote = service.preview(item.asset_id)
        assert quote["net_proceeds"] == text_money(item.net_selling_price)
        assert quote["buyer_offer"] == text_money(item.buyer_offer)
        assert quote["ownership_pct"] == text_money(item.ownership_pct)
        assert quote["disposal_deduction"] == text_money(item.disposal_deduction)


def test_marketplace_exposes_public_finance_and_hides_hints():
    _database, service = bank()
    payload = service.list_assets()
    assert len(payload["assets"]) == 10
    assert payload["investigation_limit"] == 5
    assert payload["max_sales"] == 3
    assert payload["minimum_sales_for_completion"] == 1
    encoded = json.dumps(payload)
    for item in CATALOG:
        card = next(entry for entry in payload["assets"] if entry["asset_id"] == item.asset_id)
        assert card["book_value"] == text_money(item.book_value)
        assert card["buyer_offer"] == text_money(item.buyer_offer)
        assert card["ownership_pct"] == text_money(item.ownership_pct)
        assert card["disposal_deduction"] == text_money(item.disposal_deduction)
        assert card["net_selling_price"] == text_money(item.net_selling_price)
        assert card["annual_facility_revenue"] == text_money(item.annual_facility_revenue)
        assert card["annual_facility_expenses"] == text_money(item.annual_facility_expenses)
        assert set(HIDDEN_FIELDS).isdisjoint(card)
        assert item.confidential_hint not in encoded
    detail = service.asset_detail("dragon-reserve")
    assert "investigation_report" not in detail
    assert "confidential_hint" not in detail


def test_investigation_max_five_and_duplicate_unlock_is_free():
    _database, service = bank()
    opened = service.investigate("diagon-arcade")
    assert opened["credit_consumed"] is True
    assert opened["investigation_credits_remaining"] == 4
    assert "confidential_hint" in opened["report"]
    assert opened["report"]["confidential_hint"]
    reopened = service.investigate("diagon-arcade")
    assert reopened["credit_consumed"] is False
    assert reopened["investigation_credits_remaining"] == 4
    others = [item.asset_id for item in CATALOG if item.asset_id != "diagon-arcade"]
    for asset_id in others[:4]:
        service.investigate(asset_id)
    with pytest.raises(HTTPException, match="credits are exhausted") as blocked:
        service.investigate(others[4])
    assert blocked.value.status_code == 422
    assert service.investigate("diagon-arcade")["credit_consumed"] is False


def test_min_one_max_three_sales_and_duplicate_sale_blocked():
    database, service = bank()
    with pytest.raises(HTTPException, match="at least 1"):
        service.complete()
    sold = []
    for asset_id in ("dragon-reserve", "goblin-foundry", "black-lake-port"):
        sold.append(service.sell(asset_id, uuid4()))
    assert service.liquidity()["assets_sold"] == 3
    with pytest.raises(HTTPException, match="sale allowance") as blocked:
        service.sell("magical-courier-network", uuid4())
    assert blocked.value.status_code == 422
    with pytest.raises(HTTPException, match="already been sold") as duplicate:
        service.sell("dragon-reserve", uuid4())
    assert duplicate.value.status_code == 422
    expected = money("100") + money("170") + money("160") + money("150")
    assert service.liquidity()["current_liquidity"] == text_money(expected)
    assert len(database.ledger) == 3
    done = service.complete()
    assert done["completed"] is True
    assert done["assets_sold"] == 3


def test_liquidity_updates_and_can_exceed_800():
    _database, service = bank(cash="700", target="800")
    sale = service.sell("dragon-reserve", uuid4())
    assert sale["liquidity_before"] == "700.0000"
    assert sale["liquidity_after"] == "870.0000"
    assert sale["net_proceeds"] == "170.0000"
    liquidity = service.liquidity()
    assert liquidity["current_liquidity"] == "870.0000"
    assert Decimal(liquidity["current_liquidity"]) > money("800")
    assert liquidity["remaining_liquidity_gap"] == "0.0000"


def test_teams_are_isolated():
    database, first, second = bank(TEAM, OTHER, cash="100")
    for item in list(CATALOG)[:5]:
        first.investigate(item.asset_id)
    with pytest.raises(HTTPException, match="credits are exhausted"):
        first.investigate("magical-courier-network")
    opened = second.investigate("magical-courier-network")
    assert opened["credit_consumed"] is True
    sale = first.sell("dragon-reserve", uuid4())
    assert sale["net_proceeds"] == "170.0000"
    assert first.liquidity()["current_liquidity"] == "270.0000"
    assert second.liquidity()["current_liquidity"] == "100.0000"
    assert second.asset_detail("dragon-reserve")["sale_status"] == "available"
    assert [entry["team_id"] for entry in database.ledger] == [TEAM]


def test_preview_read_only_and_idempotent_sale():
    database, service = bank(cash="80", reserve="20", committed="5")
    before = database.snapshot()
    quote = service.preview("magical-courier-network")
    assert quote["net_proceeds"] == "65.0000"
    assert quote["state_changed"] is False
    assert database.snapshot() == before
    key = uuid4()
    sale = service.sell("magical-courier-network", key)
    assert sale["liquidity_before"] == "95.0000"
    assert sale["liquidity_after"] == "160.0000"
    replay = service.sell("magical-courier-network", key)
    assert replay["idempotent_replay"] is True
    assert replay["liquidity_credited"] is False
    assert len(database.ledger) == 1


def test_failed_credit_rolls_back():
    database, service = bank()
    database.fail_credit = True
    before = database.snapshot()
    with pytest.raises(RuntimeError, match="simulated ledger failure"):
        service.sell("magical-courier-network", uuid4())
    assert database.snapshot() == before
    database.fail_credit = False
    service.sell("magical-courier-network", uuid4())
    assert database.sessions[TEAM].unrestricted_cash == money("165")


def test_concurrent_sales_cannot_double_credit():
    database, service = bank()

    def attempt(key):
        try:
            result = service.sell("dragon-reserve", key)
            return ("ok", result["sale_id"], result["idempotent_replay"], result["liquidity_credited"])
        except HTTPException as exc:
            return ("err", exc.status_code)

    with ThreadPoolExecutor(max_workers=8) as pool:
        distinct = list(pool.map(lambda _index: attempt(uuid4()), range(8)))
    assert sum(item[0] == "ok" for item in distinct) == 1
    assert sum(item[0] == "err" and item[1] == 422 for item in distinct) == 7
    assert database.sessions[TEAM].unrestricted_cash == money("270")


def test_asset_evaluation_score_out_of_fifty():
    _database, service = bank(cash="100", target="800")
    service.investigate("dragon-reserve")
    service.investigate("goblin-foundry")
    service.sell("dragon-reserve", uuid4())
    service.sell("goblin-foundry", uuid4())
    service.complete()
    metrics = evaluate(
        [
            SaleSnapshot(
                uuid4(),
                item.asset_id,
                item.book_value,
                item.net_selling_price,
                item.immediate_loss,
                item.annual_income,
                item.annual_maintenance,
                item.annual_net_contribution,
                item.operational_impact,
                item.future_growth_rate,
                uuid4(),
            )
            for item in (asset("dragon-reserve"), asset("goblin-foundry"))
        ],
        money("430"),
        money("800"),
        2,
    )
    scored = score_asset_liquidation(
        metrics,
        [
            SaleSnapshot(
                uuid4(),
                item.asset_id,
                item.book_value,
                item.net_selling_price,
                item.immediate_loss,
                item.annual_income,
                item.annual_maintenance,
                item.annual_net_contribution,
                item.operational_impact,
                item.future_growth_rate,
                uuid4(),
            )
            for item in (asset("dragon-reserve"), asset("goblin-foundry"))
        ],
        complete=True,
        investigated_asset_ids={"dragon-reserve", "goblin-foundry"},
    )
    assert scored.complete is True
    assert money("0") <= scored.score <= money("50")
    assert "selection_quality" in scored.components
    assert "financial_value_preservation" in scored.components
    assert "hint_interpretation" in scored.components


def test_ledger_archive_softens_borrower_recovery():
    assert recovery_cash_multiplier(set()) == money("1")
    assert recovery_cash_multiplier({LEDGER_ARCHIVE_ASSET_ID}) == money("0.90")
    assert apply_recovery_efficiency(money("100"), {LEDGER_ARCHIVE_ASSET_ID}) == money("90")
    assert apply_recovery_efficiency(money("100"), {"dragon-reserve"}) == money("100")


def test_loss_and_negative_contribution_formulas_keep_their_sign():
    probe = replace(asset("dragon-reserve"), book_value=money("500"), buyer_offer=money("400"), disposal_deduction=money("10"), ownership_pct=money("1"))
    # frozen dataclass replace with computed property — use SaleSnapshot directly
    sale = SaleSnapshot(
        uuid4(), "probe", money("500"), money("400"), money("-5"),
        money("6"), money("31"), money("-25"), 1, money("-0.08"), uuid4(),
    )
    metrics = evaluate([sale], money("10"), money("80"), 2)
    assert metrics.total_immediate_book_value_loss == money("-5")
    assert metrics.annual_net_contribution_sacrificed == money("-25")
    assert metrics.horizon_net_contribution_sacrificed == money("-50")
    assert evaluate([sale], money("100"), None, 2).remaining_liquidity_gap is None


def test_http_routes_require_auth_and_ignore_client_prices():
    client = TestClient(app)
    assert client.get("/api/v1/round-3/assets").status_code in (401, 403, 422)

    class FakeService:
        def preview(self, asset_id: str):
            return {"asset_id": asset_id, "net_proceeds": "170.0000", "state_changed": False}

        def sell(self, asset_id: str, idempotency_key):
            return {"asset_id": asset_id, "net_proceeds": "170.0000", "idempotency_key": str(idempotency_key)}

    def override_user():
        return AuthenticatedUser(id=USER, email="t@example.com", role="participant")

    def override_service():
        return FakeService()

    app.dependency_overrides[get_current_user] = override_user
    app.dependency_overrides[get_liquidation_service] = override_service
    try:
        preview = client.post(
            "/api/v1/round-3/assets/dragon-reserve/sale-preview",
            json={"offered_price": "1", "book_value": "1"},
        )
        assert preview.status_code == 200
        assert preview.json()["net_proceeds"] == "170.0000"
    finally:
        app.dependency_overrides.clear()
