from decimal import Decimal, InvalidOperation
from typing import Any


class TreasuryCalculationError(ValueError):
    pass


def decimal_value(value: object, label: str) -> Decimal:
    try:
        result = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise TreasuryCalculationError(f"{label} must be an exact decimal value") from exc
    if not result.is_finite():
        raise TreasuryCalculationError(f"{label} must be finite")
    return result


def compare_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Return objective discrepancies without inferring fraud or intent."""
    compared: list[dict[str, Any]] = []
    for record in records:
        declared = record.get("declared_value")
        verified = record.get("verified_value")
        warnings: list[str] = []
        absolute = percentage = None
        status = "consistent"
        if verified is None:
            status = "missing_verification"
        elif record.get("declared_unit") != record.get("verified_unit"):
            status = "unit_mismatch"
        elif record.get("declared_period") != record.get("verified_period"):
            status = "period_mismatch"
        else:
            left = decimal_value(declared, f"{record.get('id', 'record')}.declared_value")
            right = decimal_value(verified, f"{record.get('id', 'record')}.verified_value")
            absolute = left - right
            if right == 0:
                warnings.append("percentage_difference_unavailable_zero_verified_value")
            else:
                percentage = (absolute / abs(right)) * Decimal("100")
            if absolute != 0:
                status = "discrepancy"
        compared.append({**record, "difference": {
            "absolute": absolute, "percentage": percentage, "status": status,
            "warnings": warnings,
        }})
    return compared


def cashflow_history(periods: list[dict[str, Any]]) -> dict[str, Any]:
    rows: list[dict[str, Any]] = []
    previous_period: str | None = None
    for period in sorted(periods, key=lambda item: item["period"]):
        opening = decimal_value(period["opening_balance"], "opening_balance")
        inflows = sum((decimal_value(v, "cash inflow") for v in period.get("inflows", {}).values()), Decimal("0"))
        outflows = sum((decimal_value(v, "cash outflow") for v in period.get("outflows", {}).values()), Decimal("0"))
        debt = decimal_value(period.get("debt_repayment", 0), "debt_repayment")
        net = inflows - outflows - debt
        expected_close = opening + net
        reported_close = decimal_value(period["closing_balance"], "closing_balance")
        warnings = []
        if expected_close != reported_close:
            warnings.append("reported_closing_balance_does_not_reconcile")
        if previous_period and period["period"] <= previous_period:
            raise TreasuryCalculationError("Financial periods must have unique chronological labels")
        previous_period = period["period"]
        rows.append({**period, "total_inflows": inflows, "total_outflows": outflows,
                     "net_cash_flow": net, "expected_closing_balance": expected_close,
                     "reconciles": expected_close == reported_close, "warnings": warnings})
    return {"periods": rows, "series": {
        "periods": [row["period"] for row in rows],
        "net_cash_flow": [row["net_cash_flow"] for row in rows],
        "closing_balance": [row["closing_balance"] for row in rows],
    }}


def calculate_metrics(definitions: list[dict[str, Any]], inputs: dict[str, object]) -> list[dict[str, Any]]:
    """Evaluate the small approved formula vocabulary; never evaluate authored code."""
    allowed = {item["id"]: decimal_value(value, item["id"]) for item, value in (
        ({"id": key}, value) for key, value in inputs.items()
    )}
    output: list[dict[str, Any]] = []
    for definition in definitions:
        formula = definition["formula"]
        args = [allowed.get(key) for key in definition.get("inputs", [])]
        if any(value is None for value in args):
            raise TreasuryCalculationError(f"Missing input for metric {definition['id']}")
        warnings: list[str] = []
        if formula == "subtract":
            value = args[0] - sum(args[1:], Decimal("0"))
        elif formula == "add":
            value = sum(args, Decimal("0"))
        elif formula == "ratio":
            if args[1] == 0:
                value = None
                warnings.append("division_by_zero")
            else:
                value = args[0] / args[1]
        elif formula == "minimum":
            value = min(args)
        else:
            raise TreasuryCalculationError(f"Unsupported approved formula: {formula}")
        output.append({"id": definition["id"], "label": definition["label"],
                       "value": value, "unit": definition.get("unit"),
                       "formula": formula, "inputs": definition.get("inputs", []),
                       "source_evidence_ids": definition.get("source_evidence_ids", []),
                       "warnings": warnings})
    return output
