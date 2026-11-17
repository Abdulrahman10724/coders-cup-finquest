from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from typing import Mapping


class FinancialValidationError(ValueError):
    pass


@dataclass(frozen=True)
class BorrowerRule:
    key: str
    requested: Decimal
    minimum: Decimal = Decimal("0")
    maximum: Decimal | None = None


@dataclass(frozen=True)
class ScenarioRule:
    treasury: Decimal
    reserve: Decimal
    amount_policy: str
    allow_partial: bool
    minimum: Decimal
    maximum: Decimal | None
    borrowers: tuple[BorrowerRule, ...]


def amount(value: object, label: str = "amount") -> Decimal:
    try:
        result = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise FinancialValidationError(f"{label} is not a valid monetary amount") from exc
    if not result.is_finite() or result < 0:
        raise FinancialValidationError(f"{label} must be finite and non-negative")
    return result


def calculate(rule: ScenarioRule, allocations: Mapping[str, object]) -> dict:
    known = {borrower.key: borrower for borrower in rule.borrowers}
    unknown = set(allocations) - set(known)
    if unknown:
        raise FinancialValidationError(f"Unknown borrower: {sorted(unknown)[0]}")
    normalized: dict[str, Decimal] = {}
    lines: list[dict] = []
    for key, borrower in known.items():
        approved = amount(allocations.get(key, 0), f"allocation for {key}")
        if rule.amount_policy == "integer" and approved != approved.to_integral_value():
            raise FinancialValidationError(f"allocation for {key} must be an integer")
        ceiling = min(filter(lambda value: value is not None,
                             (borrower.requested, borrower.maximum, rule.maximum)))
        floor = max(rule.minimum, borrower.minimum)
        if approved > ceiling:
            raise FinancialValidationError(f"allocation for {key} exceeds its configured maximum/request")
        if approved and approved < floor:
            raise FinancialValidationError(f"allocation for {key} is below its configured minimum")
        if not rule.allow_partial and approved not in {Decimal("0"), borrower.requested}:
            raise FinancialValidationError(f"partial allocation is not allowed for {key}")
        normalized[key] = approved
        lines.append({"borrower_key": key, "requested_amount": borrower.requested,
                      "approved_amount": approved, "shortfall": borrower.requested - approved})
    total = sum(normalized.values(), Decimal("0"))
    available = rule.treasury - rule.reserve
    if total > available:
        raise FinancialValidationError("total allocation exceeds treasury after required reserve")
    remaining = rule.treasury - total
    utilization = Decimal("0") if rule.treasury == 0 else total / rule.treasury
    return {"allocations": normalized, "lines": lines, "total_allocated": total,
            "remaining_treasury": remaining, "treasury_utilization": utilization}
