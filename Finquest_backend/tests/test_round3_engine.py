from decimal import Decimal
import pytest
from copy import deepcopy
from app.round3.engine import CrisisRuleError, available_liquidity, opening_state, simulate

def state():
    return {"unrestricted_cash":Decimal("300"),"unallocated_round2_reserve":Decimal("40"),"restricted_cash":Decimal("100"),"committed_liquidity":Decimal("0"),"minimum_required_reserves":Decimal("75"),"outstanding_withdrawals":Decimal("180"),"paid_withdrawals":Decimal("0"),"loan_exposure":Decimal("200"),"principal_recovered":Decimal("0"),"realized_losses":Decimal("0"),"financing_liabilities":Decimal("0"),"financing_costs":Decimal("0"),"maturity_obligations":Decimal("0"),"security_commitments":Decimal("0"),"borrower_exposures":{"borrower-a":Decimal("200")},"assets":[{"key":"bond","book_value":"80","sale_value":"60","sold":False,"pledged":False}],"liabilities":[],"released_event_keys":[],"pending_consequences":[]}
def config(): return {"allowed_action_categories":["pay_withdrawal","recover_loan","sell_asset","emergency_financing","security_commitment"],"opening":{"unrestricted_cash":"300","restricted_cash":"100","minimum_required_reserves":"75","outstanding_withdrawals":"180","max_emergency_financing":"250","financing_cost_rate":"0.05"},"assets":[],"liabilities":[],"released_events":[]}
def test_crisis_actions_are_exact_and_server_constrained():
    after, ledger=simulate(state(),[{"kind":"pay_withdrawal","amount":"100"},{"kind":"recover_loan","borrower_id":"borrower-a","amount":"12.50"},{"kind":"sell_asset","asset_key":"bond"}],config())
    assert after["outstanding_withdrawals"] == Decimal("80")
    assert after["principal_recovered"] == Decimal("12.50")
    assert after["unrestricted_cash"] == Decimal("272.50")
    assert len(ledger)==3 and available_liquidity(after)==Decimal("312.50")
@pytest.mark.parametrize("action",[{"kind":"pay_withdrawal","amount":"300"},{"kind":"recover_loan","borrower_id":"other","amount":"1"},{"kind":"emergency_financing","amount":"251"}])
def test_invalid_actions_do_not_silently_mutate(action):
    with pytest.raises(CrisisRuleError): simulate(state(),[action],config())

def test_opening_state_inherits_distinct_round2_allocations():
    first=opening_state({"total_allocated":"200","remaining_treasury":"200","exposures":{"a":"200"}},config())
    second=opening_state({"total_allocated":"350","remaining_treasury":"50","exposures":{"a":"100","b":"250"}},config())
    assert first["loan_exposure"] == Decimal("200") and second["loan_exposure"] == Decimal("350")
    assert first["unallocated_round2_reserve"] == Decimal("200") and second["unallocated_round2_reserve"] == Decimal("50")
    assert first["restricted_cash"] == second["restricted_cash"] == Decimal("100")

def test_inconsistent_round2_baseline_is_rejected():
    with pytest.raises(CrisisRuleError,match="reconcile"):
        opening_state({"treasury_amount":"400","total_allocated":"200","remaining_treasury":"201","exposures":{"a":"200"}},config())

def test_preview_simulation_never_mutates_source_and_rejects_double_recovery():
    source=state(); original=deepcopy(source)
    after,_=simulate(source,[{"kind":"recover_loan","borrower_id":"borrower-a","amount":"150"}],config())
    assert source == original and after != source
    with pytest.raises(CrisisRuleError): simulate(source,[{"kind":"recover_loan","borrower_id":"borrower-a","amount":"150"},{"kind":"recover_loan","borrower_id":"borrower-a","amount":"51"}],config())

def test_commitments_are_counted_when_enforcing_reserve_floor():
    source=state(); source["committed_liquidity"]=Decimal("100")
    with pytest.raises(CrisisRuleError,match="reserve"):
        simulate(source,[{"kind":"pay_withdrawal","amount":"170"}],config())

def test_emergency_facility_is_a_cumulative_limit():
    with pytest.raises(CrisisRuleError):
        simulate(state(),[{"kind":"emergency_financing","amount":"200"},{"kind":"emergency_financing","amount":"51"}],config())

def test_financing_cost_uses_documented_four_decimal_rounding():
    rules=config(); rules["opening"]["financing_cost_rate"]="0.033333"
    after,_=simulate(state(),[{"kind":"emergency_financing","amount":"10"}],rules)
    assert after["financing_costs"] == Decimal("0.3333")

def test_encumbered_collateral_cannot_be_sold():
    source=state(); source["assets"][0]["encumbered_by"]="station-commitment"
    with pytest.raises(CrisisRuleError,match="unavailable"):
        simulate(source,[{"kind":"sell_asset","asset_key":"bond"}],config())

def test_asset_sale_without_amount_and_delayed_settlement():
    source=state(); source["assets"][0]["settlement_turns"]=2
    after,_=simulate(source,[{"kind":"sell_asset","asset_key":"bond","amount":None}],config())
    assert after["unrestricted_cash"] == Decimal("300")
    assert after["pending_asset_settlements"] == [{"asset_key":"bond","amount":Decimal("60"),"remaining_turns":2}]
    with pytest.raises(CrisisRuleError): simulate(after,[{"kind":"sell_asset","asset_key":"bond"}],config())
