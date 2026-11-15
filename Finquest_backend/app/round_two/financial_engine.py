"""Versioned, Decimal-only authoritative Round 2 financial calculations."""
from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Mapping


ZERO = Decimal("0")
ONE_HUNDRED = Decimal("100")


class RoundTwoFinancialError(ValueError):
    """A structurally invalid financial decision or ruleset."""


def decimal(value: object, label: str) -> Decimal:
    try:
        result = Decimal(str(value))
    except Exception as exc:  # Decimal raises several conversion exceptions.
        raise RoundTwoFinancialError(f"{label} must be an exact decimal") from exc
    if not result.is_finite():
        raise RoundTwoFinancialError(f"{label} must be finite")
    return result


def display(value: Decimal, places: int = 4) -> Decimal:
    quantum = Decimal(1).scaleb(-places)
    return value.quantize(quantum, rounding=ROUND_HALF_UP)


def _band(value: Decimal, bands: list[dict[str, Any]], value_key: str) -> Decimal:
    for band in bands:
        minimum = band.get("minimum_score")
        maximum = band.get("maximum_score")
        if minimum is not None and value < decimal(minimum, "band minimum"):
            continue
        if maximum is not None and value > decimal(maximum, "band maximum"):
            continue
        return decimal(band[value_key], value_key)
    raise RoundTwoFinancialError(f"No configured band covers {value}")


def _maximum_band(value: Decimal, bands: list[dict[str, Any]], value_key: str) -> Decimal:
    for band in bands:
        maximum = band.get("maximum_ltv_percent", band.get("maximum_burden_percent"))
        if maximum is None or value <= decimal(maximum, "band maximum"):
            return decimal(band[value_key], value_key)
    raise RoundTwoFinancialError(f"No configured maximum band covers {value}")


def evaluate_loan(
    borrower: Mapping[str, Any],
    principal_value: object,
    annual_rate_value: object | None,
    months_value: object | None,
    rules: Mapping[str, Any],
) -> dict[str, Any]:
    """Evaluate one selected loan using the approved flat-interest formula version."""
    principal = decimal(principal_value, "principal")
    if principal < ZERO:
        raise RoundTwoFinancialError("principal must be non-negative")

    petition = borrower.get("declaredPetition", borrower)
    income = decimal(petition.get("monthlyIncome"), "monthly income")
    expenses = decimal(petition.get("monthlyExpenses"), "monthly expenses")
    existing_debt = decimal(petition.get("existingDebt"), "existing monthly debt")
    collateral = decimal(petition.get("collateralValue", 0), "collateral")
    credit_score = decimal(petition.get("creditScore"), "credit score")
    fcf = income - expenses - existing_debt
    burden_limit = decimal(rules["maximum_payment_burden_percent"], "burden limit")
    maximum_payment = fcf * burden_limit / ONE_HUNDRED
    places = int(rules.get("rounding", {}).get("display_decimal_places", 4))

    if principal == ZERO:
        rounded_zero = display(ZERO, places)
        return {
            "principal": rounded_zero,
            "fcf": display(fcf, places),
            "maximum_payment": display(maximum_payment, places),
            "total_interest": rounded_zero,
            "total_repayment": rounded_zero,
            "monthly_instalment": rounded_zero,
            "payment_burden_percent": rounded_zero,
            "base_pd_percent": rounded_zero,
            "adjusted_pd_percent": rounded_zero,
            "ltv_percent": None,
            "lgd_percent": rounded_zero,
            "ecl": rounded_zero,
            "expected_interest": rounded_zero,
            "processing_cost": rounded_zero,
            "expected_net_profit": rounded_zero,
            "financially_eligible": False,
            "ineligibility_reasons": ["NO_LOAN"],
        }

    if annual_rate_value is None:
        raise RoundTwoFinancialError("annual interest rate is required for an approved loan")
    if months_value is None:
        raise RoundTwoFinancialError("duration is required for an approved loan")
    annual_rate = decimal(annual_rate_value, "annual interest rate")
    months = int(months_value)
    interest = rules["allowed_interest_percent"]
    minimum_rate = decimal(interest["minimum"], "minimum interest")
    maximum_rate = decimal(interest["maximum"], "maximum interest")
    step = decimal(interest["step"], "interest step")
    if annual_rate < minimum_rate or annual_rate > maximum_rate or (annual_rate - minimum_rate) % step:
        raise RoundTwoFinancialError("annual interest rate is outside the published range/step")
    if months not in set(rules["allowed_durations_months"]):
        raise RoundTwoFinancialError("duration is not allowed by the published rules")

    total_interest = principal * annual_rate / ONE_HUNDRED * Decimal(months) / Decimal(12)
    total_repayment = principal + total_interest
    monthly_instalment = total_repayment / Decimal(months)
    burden = Decimal("Infinity") if fcf <= ZERO else monthly_instalment / fcf * ONE_HUNDRED
    base_pd = _band(credit_score, rules["pd_bands"], "pd_percent")
    adjustment = _maximum_band(burden, rules["pd_adjustments"], "adjustment_points")
    adjusted_pd = min(base_pd + adjustment, decimal(rules["maximum_adjusted_pd_percent"], "PD cap"))

    if collateral <= ZERO:
        ltv = None
        lgd = decimal(rules["no_collateral_lgd_percent"], "no-collateral LGD")
    else:
        ltv = principal / collateral * ONE_HUNDRED
        lgd = _maximum_band(ltv, rules["lgd_bands"], "lgd_percent")
    ecl = principal * adjusted_pd / ONE_HUNDRED * lgd / ONE_HUNDRED
    expected_interest = total_interest * (Decimal("1") - adjusted_pd / ONE_HUNDRED)
    processing_cost = principal * decimal(rules["processing_cost_percent"], "processing cost") / ONE_HUNDRED
    expected_net_profit = expected_interest - ecl - processing_cost
    reasons: list[str] = []
    if fcf <= ZERO:
        reasons.append("NON_POSITIVE_FCF")
    if burden > burden_limit:
        reasons.append("PAYMENT_BURDEN_EXCEEDED")

    return {
        "principal": display(principal, places),
        "fcf": display(fcf, places),
        "maximum_payment": display(maximum_payment, places),
        "total_interest": display(total_interest, places),
        "total_repayment": display(total_repayment, places),
        "monthly_instalment": display(monthly_instalment, places),
        "payment_burden_percent": display(burden, places) if burden.is_finite() else None,
        "base_pd_percent": display(base_pd, places),
        "adjusted_pd_percent": display(adjusted_pd, places),
        "ltv_percent": display(ltv, places) if ltv is not None else None,
        "lgd_percent": display(lgd, places),
        "ecl": display(ecl, places),
        "expected_interest": display(expected_interest, places),
        "processing_cost": display(processing_cost, places),
        "expected_net_profit": display(expected_net_profit, places),
        "financially_eligible": not reasons,
        "ineligibility_reasons": reasons,
    }


def evaluate_portfolio(
    borrowers: list[Mapping[str, Any]], decisions: list[Mapping[str, Any]], rules: Mapping[str, Any]
) -> dict[str, Any]:
    """Validate and evaluate exactly one decision per published borrower."""
    borrower_by_key = {str(item["id"]): item for item in borrowers}
    if len(borrower_by_key) != len(borrowers):
        raise RoundTwoFinancialError("published borrower IDs are not unique")
    decision_by_key: dict[str, Mapping[str, Any]] = {}
    for decision in decisions:
        key = str(decision.get("borrower_id", ""))
        if key in decision_by_key:
            raise RoundTwoFinancialError(f"duplicate borrower decision: {key}")
        if key not in borrower_by_key:
            raise RoundTwoFinancialError(f"invalid borrower: {key}")
        decision_by_key[key] = decision
    if set(decision_by_key) != set(borrower_by_key):
        raise RoundTwoFinancialError("exactly one decision is required for every published borrower")

    lines: list[dict[str, Any]] = []
    total_allocated = ZERO
    for key, borrower in borrower_by_key.items():
        decision = decision_by_key[key]
        rejected = bool(decision.get("rejected", False))
        allocation = decimal(decision.get("allocation", 0), f"allocation for {key}")
        request = decimal(borrower["declaredPetition"]["requestedLoan"], f"request for {key}")
        if allocation != allocation.to_integral_value():
            raise RoundTwoFinancialError(f"allocation for {key} must be a whole Galleon")
        if allocation < ZERO or allocation > request:
            raise RoundTwoFinancialError(f"allocation for {key} is outside 0..{request}")
        if rejected and allocation != ZERO:
            raise RoundTwoFinancialError(f"rejected borrower {key} must have zero allocation")
        if not rejected and allocation <= ZERO:
            raise RoundTwoFinancialError(f"approved borrower {key} requires a positive allocation")
        calculation = evaluate_loan(
            borrower,
            allocation,
            None if rejected else decision.get("annual_interest_rate"),
            None if rejected else decision.get("duration_months"),
            rules,
        )
        total_allocated += allocation
        lines.append({"borrower_id": key, "decision": "REJECTED" if rejected else "APPROVED", **calculation})

    treasury = decimal(rules["treasury_galleons"], "treasury")
    places = int(rules.get("rounding", {}).get("display_decimal_places", 4))
    if total_allocated > treasury:
        raise RoundTwoFinancialError("total allocation exceeds the published treasury")
    approved = sum(line["decision"] == "APPROVED" for line in lines)
    return {
        "lines": lines,
        "total_allocated": display(total_allocated, places),
        "remaining_treasury": display(treasury - total_allocated, places),
        "total_expected_interest": display(sum((line["expected_interest"] for line in lines), ZERO), places),
        "total_ecl": display(sum((line["ecl"] for line in lines), ZERO), places),
        "total_processing_cost": display(sum((line["processing_cost"] for line in lines), ZERO), places),
        "total_expected_net_profit": display(sum((line["expected_net_profit"] for line in lines), ZERO), places),
        "approved_borrower_count": approved,
        "rejected_borrower_count": len(lines) - approved,
    }

