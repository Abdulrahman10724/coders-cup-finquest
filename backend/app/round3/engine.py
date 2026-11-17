from __future__ import annotations

from copy import deepcopy
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any
from app.round3.living_vault import ACTIONS as STATION_ACTIONS, LivingVaultError, apply_station_action, initialize_gameplay


ZERO = Decimal("0")
MONEY_QUANTUM = Decimal("0.0001")


class CrisisRuleError(ValueError):
    pass


def opening_state(baseline: dict[str, Any], config: dict[str, Any]) -> dict[str, Any]:
    """Build the canonical state only from persisted baseline and authored rules.

    Round 3 opening liquidity (available) =
      previous remaining liquidity (opening.unrestricted_cash)
      + unused Round 2 lending allocation (baseline.remaining_treasury)
      − committed_liquidity

    Unused Round 2 allocation is treasury_amount − total_allocated and is stored
    once as unallocated_round2_reserve. Re-entering Round 3 must not re-credit it.
    """
    opening = config["opening"]
    total_allocated = money(baseline["total_allocated"])
    treasury = money(baseline.get("treasury_amount", total_allocated + money(baseline["remaining_treasury"])))
    remaining = money(baseline["remaining_treasury"])
    exposure_total = sum((money(value) for value in baseline["exposures"].values()), ZERO)
    if total_allocated + remaining != treasury or exposure_total != total_allocated:
        raise CrisisRuleError("The finalized Round 2 baseline does not reconcile.")
    state = {
        "original_round2_treasury": treasury,
        "unrestricted_cash": money(opening["unrestricted_cash"]),
        "unallocated_round2_reserve": remaining,
        "restricted_cash": money(opening["restricted_cash"]), "committed_liquidity": ZERO,
        "minimum_required_reserves": money(opening["minimum_required_reserves"]),
        "outstanding_withdrawals": money(opening["outstanding_withdrawals"]), "paid_withdrawals": ZERO,
        "loan_exposure": total_allocated, "principal_recovered": ZERO,
        "realized_losses": ZERO, "financing_liabilities": ZERO, "financing_costs": ZERO,
        "maturity_obligations": ZERO, "security_commitments": ZERO,
        "borrower_exposures": deepcopy(baseline["exposures"]), "assets": deepcopy(config.get("assets", [])),
        "liabilities": deepcopy(config.get("liabilities", [])), "pending_asset_settlements": [],
        "collateral_commitments": [],
        "released_event_keys": [event["key"] for event in config.get("released_events", []) if event.get("released") is True],
        "pending_consequences": [],
    }
    return initialize_gameplay(state, config)


def money(value: Any) -> Decimal:
    try:
        value = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise CrisisRuleError("Amounts must be valid decimal values.") from exc
    if not value.is_finite():
        raise CrisisRuleError("Amounts must be finite decimal values.")
    return value


def rounded_money(value: Any) -> Decimal:
    return money(value).quantize(MONEY_QUANTUM, rounding=ROUND_HALF_UP)


def available_liquidity(state: dict[str, Any]) -> Decimal:
    return money(state["unrestricted_cash"]) + money(state["unallocated_round2_reserve"]) - money(state["committed_liquidity"])


def _spend(state: dict[str, Any], amount: Decimal) -> None:
    if amount <= ZERO or amount > available_liquidity(state):
        raise CrisisRuleError("This action exceeds available unrestricted liquidity.")
    unrestricted = money(state["unrestricted_cash"])
    from_unrestricted = min(unrestricted, amount)
    state["unrestricted_cash"] = unrestricted - from_unrestricted
    state["unallocated_round2_reserve"] = money(state["unallocated_round2_reserve"]) - (amount - from_unrestricted)
    if available_liquidity(state) < money(state["minimum_required_reserves"]):
        raise CrisisRuleError("This action would breach the required reserve floor.")


def apply_action(state: dict[str, Any], action: dict[str, Any], config: dict[str, Any]) -> list[dict[str, Any]]:
    """Apply one server-validated action. Mutates only the supplied working copy."""
    kind = action["kind"]
    allowed = set(config["allowed_action_categories"])
    if kind not in allowed:
        raise CrisisRuleError("That action is not available in this crisis scenario.")
    ledger: list[dict[str, Any]] = []
    amount = ZERO if action.get("amount") is None else money(action["amount"])
    if kind == "pay_withdrawal":
        if amount <= ZERO or amount > money(state["outstanding_withdrawals"]):
            raise CrisisRuleError("Withdrawal payment is invalid or exceeds the outstanding demand.")
        _spend(state, amount); state["outstanding_withdrawals"] = money(state["outstanding_withdrawals"]) - amount
        state["paid_withdrawals"] = money(state["paid_withdrawals"]) + amount
        ledger.append({"entry_type":"withdrawal_payment","resource_key":"cash","amount":amount,"direction":"debit"})
    elif kind == "recover_loan":
        borrower_id = str(action.get("borrower_id", "")); exposures = dict(state["borrower_exposures"])
        if borrower_id not in exposures or amount <= ZERO or amount > money(exposures[borrower_id]):
            raise CrisisRuleError("Loan recovery must reference an inherited borrower exposure and cannot exceed it.")
        exposures[borrower_id] = money(exposures[borrower_id]) - amount; state["borrower_exposures"] = exposures
        state["loan_exposure"] = money(state["loan_exposure"]) - amount; state["principal_recovered"] = money(state["principal_recovered"]) + amount
        state["unrestricted_cash"] = money(state["unrestricted_cash"]) + amount
        ledger.append({"entry_type":"loan_recovery","resource_key":borrower_id,"amount":amount,"direction":"credit"})
    elif kind == "sell_asset":
        asset_key = str(action.get("asset_key", "")); assets = deepcopy(state["assets"])
        asset = next((item for item in assets if item.get("key") == asset_key), None)
        if not asset or asset.get("sold") or asset.get("pledged") or asset.get("encumbered_by"):
            raise CrisisRuleError("This asset is unavailable for sale.")
        proceeds = money(asset["sale_value"]); asset["sold"] = True
        settlement_turns = int(asset.get("settlement_turns", 0))
        if settlement_turns < 0:
            raise CrisisRuleError("Asset settlement delay cannot be negative.")
        state["assets"] = assets
        if settlement_turns:
            settlements = deepcopy(state.get("pending_asset_settlements", []))
            settlements.append({"asset_key": asset_key, "amount": proceeds, "remaining_turns": settlement_turns})
            state["pending_asset_settlements"] = settlements
        else:
            state["unrestricted_cash"] = money(state["unrestricted_cash"]) + proceeds
        state["realized_losses"] = money(state["realized_losses"]) + max(ZERO, money(asset["book_value"]) - proceeds)
        ledger.append({"entry_type":"asset_sale","resource_key":asset_key,"amount":proceeds,"direction":"credit"})
    elif kind == "emergency_financing":
        limit = money(config["opening"]["max_emergency_financing"])
        if amount <= ZERO or money(state["financing_liabilities"]) + amount > limit:
            raise CrisisRuleError("Emergency financing amount exceeds the authorized facility.")
        cost = rounded_money(amount * money(config["opening"]["financing_cost_rate"]))
        state["unrestricted_cash"] = money(state["unrestricted_cash"]) + amount
        state["financing_liabilities"] = money(state["financing_liabilities"]) + amount
        state["financing_costs"] = money(state["financing_costs"]) + cost
        state["maturity_obligations"] = money(state["maturity_obligations"]) + amount + cost
        ledger.append({"entry_type":"emergency_financing","resource_key":"facility","amount":amount,"direction":"credit"})
    elif kind == "security_commitment":
        if amount <= ZERO or amount > available_liquidity(state):
            raise CrisisRuleError("This security commitment exceeds available liquidity.")
        if money(state["unrestricted_cash"]) + money(state["unallocated_round2_reserve"]) - amount < money(state["minimum_required_reserves"]):
            raise CrisisRuleError("This commitment would breach the required reserve floor.")
        state["committed_liquidity"] = money(state["committed_liquidity"]) + amount
        state["security_commitments"] = money(state["security_commitments"]) + amount
        ledger.append({"entry_type":"security_commitment","resource_key":"vault-security","amount":amount,"direction":"memo"})
    else:
        raise CrisisRuleError("Unknown action.")
    return ledger


def simulate(state: dict[str, Any], actions: list[dict[str, Any]], config: dict[str, Any], *, chapter_key: str | None = None, turn: int = 1) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    working = deepcopy(state); ledger: list[dict[str, Any]] = []
    seen: set[str] = set()
    for action in actions:
        action_id = str(action.get("action_id") or "")
        dependencies = {str(value) for value in action.get("depends_on", [])}
        if action_id and action_id in seen: raise CrisisRuleError("Duplicate action ID in plan.")
        if not dependencies.issubset(seen): raise CrisisRuleError("Action dependencies must reference earlier actions in the same plan.")
        if action["kind"] in STATION_ACTIONS and config.get("stations"):
            if not chapter_key: raise CrisisRuleError("Station action requires an active chapter.")
            try: events=apply_station_action(working,action,config,chapter_key,turn)
            except LivingVaultError as exc: raise CrisisRuleError(str(exc)) from exc
            ledger.extend({"entry_type":event["type"],"resource_key":event["object_ids"][0] if event["object_ids"] else "bank","amount":Decimal("0"),"direction":"memo","metadata":event} for event in events)
        else:
            ledger.extend(apply_action(working, action, config))
        if action_id: seen.add(action_id)
    return working, ledger
