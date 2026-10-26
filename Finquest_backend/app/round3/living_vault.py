"""Deterministic Phase 6B station mechanics operating on the canonical bank state."""
from __future__ import annotations

from copy import deepcopy
from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Callable

ZERO = Decimal("0")
Q = Decimal("0.0001")


class LivingVaultError(ValueError):
    pass


def dec(value: Any) -> Decimal:
    try:
        result = Decimal(str(value))
    except Exception as exc:
        raise LivingVaultError("Invalid exact decimal value.") from exc
    if not result.is_finite():
        raise LivingVaultError("Financial amounts must be finite.")
    return result


def quant(value: Any) -> Decimal:
    return dec(value).quantize(Q, rounding=ROUND_HALF_UP)


def _by_key(values: list[dict], key: str, label: str) -> dict:
    item = next((value for value in values if value.get("key") == key), None)
    if not item:
        raise LivingVaultError(f"Unknown or unavailable {label}.")
    return item


def initialize_gameplay(state: dict[str, Any], config: dict[str, Any]) -> dict[str, Any]:
    result = deepcopy(state)
    stations = config.get("stations", {})
    flow = stations.get("gold_flow", {})
    source_values={"unrestricted_cash":result["unrestricted_cash"],"unallocated_round2_reserve":result["unallocated_round2_reserve"],"restricted_cash":result["restricted_cash"]}
    balances = {item["key"]: dec(source_values[item["opening_source"]] if item.get("opening_source") else item.get("opening_balance", 0)) for item in flow.get("nodes", [])}
    unrestricted_total = sum((amount for key, amount in balances.items()
                              if not _by_key(flow.get("nodes", []), key, "vault node").get("restricted")), ZERO)
    expected = dec(result["unrestricted_cash"]) + dec(result["unallocated_round2_reserve"])
    if balances and unrestricted_total != expected:
        raise LivingVaultError("Authored unrestricted vault balances do not reconcile with opening liquidity.")
    result.update({
        "vault_balances": balances,
        "channel_usage": {},
        "pending_transfers": [],
        "obligations": deepcopy(stations.get("bank_run", {}).get("obligations", [])),
        "financing_facilities": deepcopy(stations.get("bank_run", {}).get("facilities", [])),
        "scheduled_collections": [],
        "borrower_decisions": {},
        "defense_resources": deepcopy(stations.get("vault_defense", {}).get("resources", [])),
        "defense_deployments": [],
        "known_threats": [],
        "resolved_threats": [],
        "domain_events": [],
    })
    for obligation in result["obligations"]:
        obligation.setdefault("paid", "0"); obligation.setdefault("status", "open")
    for facility in result["financing_facilities"]:
        facility.setdefault("drawn", "0")
    return result


def _spend(state: dict[str, Any], amount: Decimal) -> None:
    available = dec(state["unrestricted_cash"]) + dec(state["unallocated_round2_reserve"]) - dec(state["committed_liquidity"])
    if amount <= ZERO or available - amount < dec(state["minimum_required_reserves"]):
        raise LivingVaultError("Action would exceed available liquidity or breach the reserve floor.")
    cash = dec(state["unrestricted_cash"]); from_cash = min(cash, amount)
    state["unrestricted_cash"] = cash - from_cash
    state["unallocated_round2_reserve"] = dec(state["unallocated_round2_reserve"]) - (amount - from_cash)


def _consume_vault(state: dict[str, Any], node: str, amount: Decimal) -> None:
    balance=dec(state["vault_balances"].get(node,0))
    if balance<amount: raise LivingVaultError("Configured payment vault has insufficient routed funds.")
    state["vault_balances"][node]=balance-amount


def _event(kind: str, station: str, turn: int, objects: list[str], changes: dict[str, Any]) -> dict:
    return {"type": kind, "station_id": station, "turn": turn, "object_ids": objects,
            "changes": {key: str(value) if isinstance(value, Decimal) else value for key, value in changes.items()}}


def route_gold(state: dict, action: dict, config: dict, turn: int) -> list[dict]:
    station = config["stations"]["gold_flow"]
    channel = _by_key(station["channels"], str(action.get("resource_id", "")), "gold channel")
    source, target = str(action.get("source_id", "")), str(action.get("target_id", ""))
    if channel["source"] != source or channel["target"] != target:
        raise LivingVaultError("The selected channel does not connect those vault nodes.")
    if turn < int(channel.get("available_turn", 1)):
        raise LivingVaultError("The selected channel is not available this turn.")
    amount = dec(action.get("amount")); usage = dec(state["channel_usage"].get(channel["key"], 0))
    if amount <= ZERO or usage + amount > dec(channel["capacity"]):
        raise LivingVaultError("Channel capacity exceeded.")
    balances = dict(state["vault_balances"])
    fee = quant(dec(channel.get("fixed_fee", 0)) + amount * dec(channel.get("fee_rate", 0)))
    if dec(balances.get(source, 0)) < amount + fee:
        raise LivingVaultError("Insufficient source vault balance.")
    source_node = _by_key(station["nodes"], source, "source vault")
    target_node = _by_key(station["nodes"], target, "target vault")
    if source_node.get("restricted") and not target_node.get("accepts_restricted"):
        raise LivingVaultError("Restricted funds cannot use this destination.")
    balances[source] = dec(balances[source]) - amount - fee
    state["channel_usage"] = {**state["channel_usage"], channel["key"]: usage + amount}
    if fee:
        _spend(state, fee)
    delay = int(channel.get("settlement_turns", 0))
    if delay:
        state["pending_transfers"] = [*state["pending_transfers"], {
            "channel_key": channel["key"], "target": target, "amount": amount,
            "settlement_turn": turn + delay,
        }]
    else:
        balances[target] = dec(balances.get(target, 0)) + amount
    state["vault_balances"] = balances
    return [_event("gold_transfer_committed", "gold-flow", turn, [channel["key"], source, target],
                   {"amount": amount, "fee": fee, "settlement_turn": turn + delay})]


def pay_obligation(state: dict, action: dict, config: dict, turn: int) -> list[dict]:
    station=config["stations"]["bank_run"]
    obligation = _by_key(state["obligations"], str(action.get("resource_id", "")), "withdrawal obligation")
    if not obligation.get("released", True) or obligation.get("status") == "paid":
        raise LivingVaultError("Obligation is unavailable or already paid.")
    amount = dec(action.get("amount")); remaining = dec(obligation["amount"]) - dec(obligation.get("paid", 0))
    if amount <= ZERO or amount > remaining:
        raise LivingVaultError("Payment exceeds the remaining obligation.")
    payment_node=station.get("payment_node")
    if not payment_node or action.get("source_id")!=payment_node:
        raise LivingVaultError("Payment must use the configured settlement vault.")
    _consume_vault(state,payment_node,amount)
    _spend(state, amount); obligation["paid"] = dec(obligation.get("paid", 0)) + amount
    state["paid_withdrawals"] = dec(state["paid_withdrawals"]) + amount
    state["outstanding_withdrawals"] = max(ZERO, dec(state["outstanding_withdrawals"]) - amount)
    if dec(obligation["paid"]) == dec(obligation["amount"]): obligation["status"] = "paid"
    return [_event("withdrawal_paid", "bank-run", turn, [obligation["key"]], {"amount": amount})]


def draw_financing(state: dict, action: dict, config: dict, turn: int) -> list[dict]:
    facility = _by_key(state["financing_facilities"], str(action.get("resource_id", "")), "financing facility")
    amount = dec(action.get("amount")); drawn = dec(facility.get("drawn", 0))
    if amount <= ZERO or drawn + amount > dec(facility["limit"]):
        raise LivingVaultError("Financing facility capacity exceeded.")
    collateral = action.get("asset_key")
    if facility.get("collateral_required"):
        if not collateral: raise LivingVaultError("This facility requires eligible collateral.")
        asset = _by_key(state["assets"], str(collateral), "collateral asset")
        if asset.get("sold") or asset.get("pledged") or asset.get("encumbered_by") or not asset.get("collateral_eligible"):
            raise LivingVaultError("Collateral is ineligible or already committed.")
        asset["pledged"] = True; asset["encumbered_by"] = facility["key"]
        state["collateral_commitments"] = [*state["collateral_commitments"], {"asset_key": collateral, "facility_key": facility["key"]}]
    fee = quant(amount * dec(facility.get("upfront_fee_rate", 0)))
    cost = quant(amount * dec(facility.get("financing_rate", 0)))
    net = amount - fee
    if net <= ZERO: raise LivingVaultError("Financing fees consume all proceeds.")
    facility["drawn"] = drawn + amount
    state["unrestricted_cash"] = dec(state["unrestricted_cash"]) + net
    proceeds_node=facility["proceeds_node"]; state["vault_balances"][proceeds_node]=dec(state["vault_balances"].get(proceeds_node,0))+net
    state["financing_liabilities"] = dec(state["financing_liabilities"]) + amount
    state["financing_costs"] = dec(state["financing_costs"]) + fee + cost
    state["maturity_obligations"] = dec(state["maturity_obligations"]) + amount + cost
    state["pending_consequences"] = [*state["pending_consequences"], {"type":"financing_maturity","facility_key":facility["key"],"amount":amount+cost,"due_turn":int(facility["repayment_turn"]),"applied":False}]
    return [_event("funding_drawn", "bank-run", turn, [facility["key"]] + ([str(collateral)] if collateral else []), {"gross":amount,"fee":fee,"net":net})]


def recover_debt(state: dict, action: dict, config: dict, turn: int) -> list[dict]:
    station=config["stations"]["debt_recovery"]; borrower=str(action.get("borrower_id", ""))
    exposure=dec(state["borrower_exposures"].get(borrower, 0))
    if exposure <= ZERO: raise LivingVaultError("Borrower has no funded Round 2 exposure.")
    rule=_by_key(station["borrowers"], borrower, "borrower recovery rule")
    option=_by_key(rule["options"], str(action.get("option_id", "")), "recovery option")
    if state["borrower_decisions"].get(borrower): raise LivingVaultError("A recovery decision already exists for this borrower.")
    principal=min(exposure,dec(option["principal_recovery"])); cost=dec(option.get("collection_cost",0))
    if cost:
        _consume_vault(state,station["collection_cost_node"],cost); _spend(state,cost)
    delay=int(option.get("settlement_turns",0)); state["borrower_decisions"][borrower]=option["key"]
    if delay:
        state["scheduled_collections"]=[*state["scheduled_collections"],{"borrower_id":borrower,"principal":principal,"settlement_turn":turn+delay,"proceeds_node":station["proceeds_node"],"status":"pending"}]
    else:
        state["borrower_exposures"][borrower]=exposure-principal; state["loan_exposure"]=dec(state["loan_exposure"])-principal
        state["principal_recovered"]=dec(state["principal_recovered"])+principal; state["unrestricted_cash"]=dec(state["unrestricted_cash"])+principal
        state["vault_balances"][station["proceeds_node"]]=dec(state["vault_balances"].get(station["proceeds_node"],0))+principal
    return [_event("loan_recovery_scheduled" if delay else "loan_recovery_settled","debt-recovery",turn,[borrower,option["key"]],{"principal":principal,"cost":cost,"settlement_turn":turn+delay})]


def sell_asset(state: dict, action: dict, config: dict, turn: int) -> list[dict]:
    asset=_by_key(state["assets"],str(action.get("asset_key", "")),"auction asset")
    if asset.get("sold") or asset.get("pledged") or asset.get("encumbered_by"): raise LivingVaultError("Asset is sold, pledged, or encumbered.")
    proceeds=dec(asset["sale_value"]); cost=dec(asset.get("selling_cost",0)); net=proceeds-cost
    if net < ZERO: raise LivingVaultError("Asset sale costs exceed proceeds.")
    asset["sold"]=True; asset["sale_status"]="pending" if int(asset.get("settlement_turns",0)) else "settled"
    state["realized_losses"]=dec(state["realized_losses"])+max(ZERO,dec(asset["book_value"])-net)
    delay=int(asset.get("settlement_turns",0))
    proceeds_node=config["stations"]["emergency_auction"]["proceeds_node"]
    if delay: state["pending_asset_settlements"]=[*state["pending_asset_settlements"],{"asset_key":asset["key"],"amount":net,"settlement_turn":turn+delay,"proceeds_node":proceeds_node,"status":"pending"}]
    else:
        state["unrestricted_cash"]=dec(state["unrestricted_cash"])+net; state["vault_balances"][proceeds_node]=dec(state["vault_balances"].get(proceeds_node,0))+net
    return [_event("asset_sale_committed","emergency-auction",turn,[asset["key"]],{"net_proceeds":net,"settlement_turn":turn+delay})]


def deploy_defense(state: dict, action: dict, config: dict, turn: int) -> list[dict]:
    station=config["stations"]["vault_defense"]; sector=_by_key(station["sectors"],str(action.get("target_id", "")),"vault sector")
    resource=_by_key(state["defense_resources"],str(action.get("resource_id", "")),"defense resource")
    if sector["key"] not in resource["eligible_sectors"]: raise LivingVaultError("Defense resource is not eligible for this sector.")
    used=sum(1 for item in state["defense_deployments"] if item["resource_key"]==resource["key"])
    if used >= int(resource["capacity"]): raise LivingVaultError("Defense resource capacity is exhausted.")
    if any(item["sector_key"]==sector["key"] and item["resource_key"]==resource["key"] for item in state["defense_deployments"]): raise LivingVaultError("Duplicate defense placement.")
    cost=dec(resource["cost"]); _consume_vault(state,station["payment_node"],cost); _spend(state,cost)
    state["security_commitments"]=dec(state["security_commitments"])+cost
    state["defense_deployments"]=[*state["defense_deployments"],{"sector_key":sector["key"],"resource_key":resource["key"],"turn":turn}]
    return [_event("defense_deployed","vault-defense",turn,[sector["key"],resource["key"]],{"cost":cost})]


ACTIONS: dict[str, tuple[str, Callable]] = {
    "route_gold": ("gold-flow", route_gold), "pay_obligation": ("bank-run", pay_obligation),
    "draw_financing": ("bank-run", draw_financing), "recover_debt": ("debt-recovery", recover_debt),
    "sell_asset": ("emergency-auction", sell_asset), "deploy_defense": ("vault-defense", deploy_defense),
}


def apply_station_action(state: dict, action: dict, config: dict, chapter_key: str, turn: int) -> list[dict]:
    kind=str(action.get("kind", ""))
    if kind not in ACTIONS: raise LivingVaultError("Unsupported station action.")
    station, handler=ACTIONS[kind]
    chapter=_by_key(config["chapters"],chapter_key,"chapter")
    if station not in chapter.get("stations", []): raise LivingVaultError("Station is locked in the current chapter.")
    events=handler(state,action,config,turn); state["domain_events"]=[*state.get("domain_events",[]),*events]
    return events


def advance_turn(state: dict, config: dict, current_turn: int) -> tuple[dict, list[dict]]:
    """Advance logical time once and settle due public financial effects in fixed order."""
    working=deepcopy(state); target=current_turn+1; events=[]
    for transfer in working["pending_transfers"]:
        if transfer.get("status","pending")=="pending" and int(transfer["settlement_turn"])<=target:
            working["vault_balances"][transfer["target"]]=dec(working["vault_balances"].get(transfer["target"],0))+dec(transfer["amount"]); transfer["status"]="settled"
            events.append(_event("gold_transfer_settled","gold-flow",target,[transfer["channel_key"]],{"amount":dec(transfer["amount"])}))
    for settlement in working["pending_asset_settlements"]:
        if settlement.get("status")=="pending" and int(settlement["settlement_turn"])<=target:
            working["unrestricted_cash"]=dec(working["unrestricted_cash"])+dec(settlement["amount"]); settlement["status"]="settled"
            node=settlement["proceeds_node"]; working["vault_balances"][node]=dec(working["vault_balances"].get(node,0))+dec(settlement["amount"])
            asset=_by_key(working["assets"],settlement["asset_key"],"asset"); asset["sale_status"]="settled"
            events.append(_event("asset_proceeds_settled","emergency-auction",target,[settlement["asset_key"]],{"amount":dec(settlement["amount"])}))
    for collection in working["scheduled_collections"]:
        if collection.get("status")=="pending" and int(collection["settlement_turn"])<=target:
            borrower=collection["borrower_id"]; principal=dec(collection["principal"]); exposure=dec(working["borrower_exposures"][borrower])
            if principal>exposure: raise LivingVaultError("Scheduled recovery exceeds remaining principal.")
            working["borrower_exposures"][borrower]=exposure-principal; working["loan_exposure"]=dec(working["loan_exposure"])-principal
            working["principal_recovered"]=dec(working["principal_recovered"])+principal; working["unrestricted_cash"]=dec(working["unrestricted_cash"])+principal; collection["status"]="settled"
            node=collection["proceeds_node"]; working["vault_balances"][node]=dec(working["vault_balances"].get(node,0))+principal
            events.append(_event("loan_recovery_settled","debt-recovery",target,[borrower],{"principal":principal}))
    for consequence in working["pending_consequences"]:
        if consequence.get("type")=="financing_maturity" and not consequence.get("applied") and int(consequence["due_turn"])<=target:
            consequence["applied"]=True
            working["obligations"].append({"key":f"maturity:{consequence['facility_key']}:{target}","amount":consequence["amount"],"paid":"0","due_turn":target,"priority":"contractual","released":True,"status":"open"})
            working["outstanding_withdrawals"]=dec(working["outstanding_withdrawals"])+dec(consequence["amount"])
            events.append(_event("financing_maturity_due","bank-run",target,[consequence["facility_key"]],{"amount":dec(consequence["amount"])}))
    for threat in config.get("events",[]):
        if threat.get("type")!="threat": continue
        if int(threat["release_turn"])==target and not any(item["key"]==threat["key"] for item in working["known_threats"]):
            working["known_threats"].append({key:value for key,value in threat.items() if key not in {"loss_if_unprotected","eligible_defenses"}})
            events.append(_event("threat_released","vault-defense",target,[threat["key"],threat["sector_key"]],{}))
        if int(threat["resolve_turn"])==target and threat["key"] not in {item["key"] for item in working["resolved_threats"]}:
            protected=any(item["sector_key"]==threat["sector_key"] and item["resource_key"] in threat["eligible_defenses"] for item in working["defense_deployments"])
            loss=ZERO if protected else dec(threat["loss_if_unprotected"])
            working["realized_losses"]=dec(working["realized_losses"])+loss
            working["resolved_threats"].append({"key":threat["key"],"sector_key":threat["sector_key"],"protected":protected,"realized_loss":loss})
            events.append(_event("threat_resolved","vault-defense",target,[threat["key"],threat["sector_key"]],{"protected":protected,"realized_loss":loss}))
    working["channel_usage"]={}; working["domain_events"]=[*working.get("domain_events",[]),*events]
    return working,events


def objective_results(state: dict, objectives: list[dict]) -> list[dict]:
    result=[]
    facts={"outstanding_withdrawals":dec(state["outstanding_withdrawals"]),"available_liquidity":dec(state["unrestricted_cash"])+dec(state["unallocated_round2_reserve"])-dec(state["committed_liquidity"]),"loan_exposure":dec(state["loan_exposure"]),"financing_costs":dec(state["financing_costs"]),"realized_losses":dec(state["realized_losses"])}
    for objective in objectives:
        actual=facts[objective["metric"]]; threshold=dec(objective["threshold"]); comparator=objective["comparator"]
        met=(actual<=threshold) if comparator=="lte" else (actual>=threshold)
        result.append({"key":objective["key"],"metric":objective["metric"],"actual":actual,"threshold":threshold,"status":"met" if met else "unmet"})
    return result


def station_contract(state: dict, config: dict, station_id: str, chapter_key: str, turn: int, revision: int) -> dict:
    chapter=_by_key(config["chapters"],chapter_key,"chapter")
    if station_id not in chapter.get("stations",[]): raise LivingVaultError("Station is locked in the current chapter.")
    station_key=station_id.replace("-","_"); authored=config["stations"].get(station_key)
    if not authored: raise LivingVaultError("Unknown station.")
    objects: Any
    if station_id=="gold-flow": objects={"nodes":authored["nodes"],"channels":authored["channels"],"balances":state["vault_balances"],"usage":state["channel_usage"],"pending":state["pending_transfers"]}
    elif station_id=="bank-run": objects={"obligations":state["obligations"],"facilities":state["financing_facilities"]}
    elif station_id=="debt-recovery": objects={"borrowers":[{**rule,"remaining_exposure":state["borrower_exposures"].get(rule["key"],"0"),"decision":state["borrower_decisions"].get(rule["key"])} for rule in authored["borrowers"] if dec(state["borrower_exposures"].get(rule["key"],0))>ZERO],"scheduled_collections":state["scheduled_collections"]}
    elif station_id=="emergency-auction": objects={"assets":state["assets"],"pending_settlements":state["pending_asset_settlements"]}
    else: objects={"sectors":authored["sectors"],"resources":state["defense_resources"],"deployments":state["defense_deployments"],"known_threats":state["known_threats"],"resolved_threats":state["resolved_threats"]}
    available=[kind for kind,(station,_) in ACTIONS.items() if station==station_id]
    return {"chapter_id":chapter_key,"turn_id":turn,"state_revision":revision,"station_id":station_id,
            "objects":objects,"available_actions":available,"constraints":authored.get("constraints",[]),
            "objectives":chapter.get("objectives",[]),"known_events":[event for event in state.get("domain_events",[]) if event.get("turn",0)<=turn],
            "warnings":[],"financial_summary":{"unrestricted_cash":state["unrestricted_cash"],"restricted_cash":state["restricted_cash"],"minimum_required_reserves":state["minimum_required_reserves"],"outstanding_withdrawals":state["outstanding_withdrawals"],"loan_exposure":state["loan_exposure"]}}
