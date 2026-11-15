from copy import deepcopy
from decimal import Decimal
from pathlib import Path
import pytest
from app.content.loader import load_content
from app.round3.engine import opening_state, simulate, CrisisRuleError
from app.round3.living_vault import advance_turn, objective_results, station_contract

CONTENT=Path(__file__).resolve().parents[2]/"competition-content"

@pytest.fixture(scope="module")
def config():
    item=next(item for item in load_content(CONTENT) if item.key=="round-3-crisis-test")
    return {**item.public,**item.private["gameplay"]}

def bank(config):
    return opening_state({"treasury_amount":"400","total_allocated":"200","remaining_treasury":"200","exposures":{"65000000-0000-4000-8000-000000000001":"100","65000000-0000-4000-8000-000000000002":"100"}},config)

def action(kind,**values): return {"kind":kind,**values}

def test_opening_gameplay_reconciles_round2_and_internal_vaults(config):
    state=bank(config)
    assert state["loan_exposure"]==Decimal("200")
    # Previous remaining liquidity (story / Round 3 opening) is 200 G; unused R2 reserve is 200 G.
    assert state["vault_balances"]["cash-vault"]==Decimal("200")
    assert state["vault_balances"]["reserve-vault"]==Decimal("200")
    assert sum(state["vault_balances"].values())==Decimal("500") # includes restricted 100

def test_gold_flow_conserves_principal_charges_fee_and_enforces_capacity(config):
    state=bank(config); before=sum(state["vault_balances"].values())
    after,ledger=simulate(state,[action("route_gold",resource_id="cash-junction",source_id="cash-vault",target_id="junction",amount="100")],config,chapter_key="bells-of-gringotts",turn=1)
    assert sum(after["vault_balances"].values())==before-Decimal("2")
    assert after["unrestricted_cash"]==Decimal("198")
    assert ledger[0]["entry_type"]=="gold_transfer_committed"
    with pytest.raises(CrisisRuleError,match="capacity"):
        simulate(state,[action("route_gold",resource_id="cash-junction",source_id="cash-vault",target_id="junction",amount="221")],config,chapter_key="bells-of-gringotts",turn=1)

def test_ordered_multi_hop_plan_and_dependency_validation(config):
    state=bank(config)
    after,_=simulate(state,[action("route_gold",action_id="11111111-1111-4111-8111-111111111111",resource_id="cash-junction",source_id="cash-vault",target_id="junction",amount="100"),action("route_gold",action_id="22222222-2222-4222-8222-222222222222",depends_on=["11111111-1111-4111-8111-111111111111"],resource_id="junction-hall",source_id="junction",target_id="payment-hall",amount="90")],config,chapter_key="bells-of-gringotts",turn=1)
    assert after["vault_balances"]["payment-hall"]==Decimal("90")
    with pytest.raises(CrisisRuleError,match="dependencies"):
        simulate(state,[action("route_gold",depends_on=["33333333-3333-4333-8333-333333333333"],resource_id="cash-junction",source_id="cash-vault",target_id="junction",amount="1")],config,chapter_key="bells-of-gringotts",turn=1)

def test_bank_run_duplicate_payment_and_cumulative_funding_collateral(config):
    state=bank(config)
    routed,_=simulate(state,[action("route_gold",resource_id="cash-junction",source_id="cash-vault",target_id="junction",amount="102"),action("route_gold",resource_id="junction-hall",source_id="junction",target_id="payment-hall",amount="100")],config,chapter_key="bells-of-gringotts",turn=1)
    paid,_=simulate(routed,[action("pay_obligation",resource_id="merchant-line",source_id="payment-hall",amount="100")],config,chapter_key="bells-of-gringotts",turn=1)
    with pytest.raises(CrisisRuleError,match="already paid"):
        simulate(paid,[action("pay_obligation",resource_id="merchant-line",source_id="payment-hall",amount="1")],config,chapter_key="bells-of-gringotts",turn=1)
    funded,_=simulate(state,[action("draw_financing",resource_id="goblin-secured",asset_key="archive-bond",amount="100")],config,chapter_key="bells-of-gringotts",turn=1)
    assert funded["assets"][0]["encumbered_by"]=="goblin-secured"
    assert funded["financing_liabilities"]==Decimal("100")
    with pytest.raises(CrisisRuleError):
        simulate(funded,[action("draw_financing",resource_id="goblin-secured",asset_key="dragon-note",amount="51")],config,chapter_key="bells-of-gringotts",turn=1)

def test_recovery_and_auction_settle_only_on_authoritative_turn(config):
    state=bank(config)
    recovery,_=simulate(state,[action("recover_debt",borrower_id="65000000-0000-4000-8000-000000000001",option_id="restructure")],config,chapter_key="broken-promises",turn=1)
    auction,_=simulate(recovery,[action("sell_asset",asset_key="archive-bond")],config,chapter_key="broken-promises",turn=1)
    assert auction["principal_recovered"]==0 and auction["unrestricted_cash"]==Decimal("198")
    turn2,_=advance_turn(auction,config,1); assert turn2["principal_recovered"]==0
    turn3,events=advance_turn(turn2,config,2)
    assert turn3["principal_recovered"]==Decimal("85")
    assert turn3["unrestricted_cash"]==Decimal("340") # 198 + 85 + net auction 57
    assert {event["type"] for event in events}=={"loan_recovery_settled","asset_proceeds_settled","threat_resolved"}
    assert turn3["resolved_threats"][0]["protected"] is False

def test_collateral_auction_conflict_and_defense_resource_limits(config):
    state=bank(config)
    funded,_=simulate(state,[action("draw_financing",resource_id="goblin-secured",asset_key="archive-bond",amount="50")],config,chapter_key="bells-of-gringotts",turn=1)
    with pytest.raises(CrisisRuleError,match="encumbered"):
        simulate(funded,[action("sell_asset",asset_key="archive-bond")],config,chapter_key="broken-promises",turn=1)
    defended,_=simulate(state,[action("deploy_defense",resource_id="shield-ward",target_id="deep-vault")],config,chapter_key="the-siege",turn=1)
    assert defended["security_commitments"]==Decimal("45")
    with pytest.raises(CrisisRuleError,match="capacity"):
        simulate(defended,[action("deploy_defense",resource_id="shield-ward",target_id="records-wing")],config,chapter_key="the-siege",turn=1)

def test_station_contract_is_frontend_ready_and_chapter_locked(config):
    state=bank(config); payload=station_contract(state,config,"gold-flow","bells-of-gringotts",1,1)
    assert payload["station_id"]=="gold-flow" and payload["available_actions"]==["route_gold"]
    assert "nodes" in payload["objects"] and "financial_summary" in payload
    with pytest.raises(Exception,match="locked"):
        station_contract(state,config,"vault-defense","bells-of-gringotts",1,1)

def test_objectives_are_facts_not_judge_scores(config):
    state=bank(config); results=objective_results(state,config["chapters"][0]["objectives"])
    assert results==[{"key":"liquidity-floor","metric":"available_liquidity","actual":Decimal("400"),"threshold":Decimal("75"),"status":"met"}]

def test_future_threat_is_hidden_then_resolves_deterministically(config):
    state=bank(config)
    assert state["known_threats"]==[]
    defended,_=simulate(state,[action("deploy_defense",resource_id="goblin-guard",target_id="records-wing")],config,chapter_key="the-siege",turn=1)
    turn2,events2=advance_turn(defended,config,1)
    assert [item["key"] for item in turn2["known_threats"]]==["records-breach"]
    assert "loss_if_unprotected" not in turn2["known_threats"][0]
    turn3,events3=advance_turn(turn2,config,2)
    assert turn3["resolved_threats"][0]["protected"] is True
    assert turn3["resolved_threats"][0]["realized_loss"]==0
    assert {event["type"] for event in events2}=={"threat_released"}
    assert {event["type"] for event in events3}=={"threat_resolved"}
