"""Bounded organizer-only Phase 6B feasibility analysis; never imported by participant APIs."""
from __future__ import annotations
from itertools import product
from typing import Any
from app.round3.engine import CrisisRuleError, opening_state, simulate
from app.round3.living_vault import advance_turn, objective_results


def bounded_analysis(config: dict[str, Any], baselines: list[dict[str, Any]], limit: int = 200) -> dict[str, Any]:
    if limit < 1 or limit > 2000: raise ValueError("Solver limit must be between 1 and 2000")
    examined=feasible=partial=0; outcomes=set(); per_shape=[]
    choices=list(product(("none","bridge","secured"),("none","fast","slow"),("none","archive","note"),("none","records","deep")))
    for shape_index,baseline in enumerate(baselines):
        shape_feasible=0
        for funding,recovery,auction,defense in choices:
            if examined>=limit: break
            examined+=1
            try:
                state=opening_state(baseline,config)
                actions=[{"kind":"route_gold","resource_id":"cash-junction","source_id":"cash-vault","target_id":"junction","amount":"102"},{"kind":"route_gold","resource_id":"junction-hall","source_id":"junction","target_id":"payment-hall","amount":"100"}]
                if funding=="bridge": actions.append({"kind":"draw_financing","resource_id":"ministry-bridge","amount":"50"})
                if funding=="secured": actions.append({"kind":"draw_financing","resource_id":"goblin-secured","asset_key":"archive-bond","amount":"75"})
                actions.append({"kind":"pay_obligation","resource_id":"merchant-line","source_id":"payment-hall","amount":"100"})
                state,_=simulate(state,actions,config,chapter_key="bells-of-gringotts",turn=1)
                chapter2=[]; first=next((key for key,value in state["borrower_exposures"].items() if float(value)>0),None)
                if first and recovery!="none":
                    available={item["key"]:{option["key"] for option in item["options"]} for item in config["stations"]["debt_recovery"]["borrowers"]}
                    preferred="collect-fast" if recovery=="fast" else "restructure"
                    option=preferred if preferred in available.get(first,set()) else next(iter(available.get(first,set())),None)
                    if option: chapter2.append({"kind":"recover_debt","borrower_id":first,"option_id":option})
                if auction=="archive": chapter2.append({"kind":"sell_asset","asset_key":"archive-bond"})
                if auction=="note": chapter2.append({"kind":"sell_asset","asset_key":"dragon-note"})
                if chapter2: state,_=simulate(state,chapter2,config,chapter_key="broken-promises",turn=1)
                if defense!="none":
                    sector="records-wing" if defense=="records" else "deep-vault"
                    resource="goblin-guard" if defense=="records" else "shield-ward"
                    state,_=simulate(state,[{"kind":"deploy_defense","resource_id":resource,"target_id":sector}],config,chapter_key="the-siege",turn=1)
                state,_=advance_turn(state,config,1); state,_=advance_turn(state,config,2)
                results=[result for chapter in config["chapters"] for result in objective_results(state,chapter.get("objectives",[]))]
                met=sum(1 for result in results if result["status"]=="met")
                if met: partial+=1
                feasible+=1; shape_feasible+=1
                outcomes.add((str(state["loan_exposure"]),str(state["financing_liabilities"]),str(state["realized_losses"]),len(state["defense_deployments"]),met))
            except CrisisRuleError:
                continue
        per_shape.append({"shape_index":shape_index,"feasible_paths":shape_feasible})
        if examined>=limit: break
    return {"bounded": examined>=limit, "states_examined":examined,"feasible_paths":feasible,
            "partial_or_better_paths":partial,"distinct_financial_outcomes":len(outcomes),
            "multiple_meaningful_strategies":len(outcomes)>=2,"per_baseline_shape":per_shape,
            "reference_paths_exposed":False}
