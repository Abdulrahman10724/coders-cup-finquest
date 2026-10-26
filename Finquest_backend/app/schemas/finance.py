from datetime import datetime
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class Borrower(BaseModel):
    id: UUID
    key: str
    name: str
    requested_amount: Decimal
    minimum_loan: Decimal
    maximum_loan: Decimal | None
    dataset_id: UUID | None = None
    context: dict[str, Any] = Field(default_factory=dict)


class FinancialScenario(BaseModel):
    id: UUID
    content_version_id: UUID
    content_key: str
    content_version: int
    ruleset_version: str
    round_id: UUID
    challenge_id: UUID
    currency_unit: str
    treasury_amount: Decimal
    amount_policy: Literal["integer", "fractional"]
    allow_partial: bool
    minimum_loan: Decimal
    maximum_loan: Decimal | None
    reserve_requirement: Decimal
    interest_policy: dict[str, Any]
    required_submission_fields: list[str]
    borrowers: list[Borrower]


class FinancialDraftUpdate(BaseModel):
    allocations: dict[str, Decimal] = Field(default_factory=dict)
    justification: str = Field(default="", max_length=20000)
    evidence_references: list[UUID] = Field(default_factory=list, max_length=50)
    expected_revision: int | None = Field(default=None, ge=1)

    @field_validator("allocations")
    @classmethod
    def bounded_allocations(cls, value: dict[str, Decimal]):
        if len(value) > 100:
            raise ValueError("Too many borrower allocations")
        return value

    @field_validator("evidence_references")
    @classmethod
    def unique_evidence(cls, value: list[UUID]):
        if len(value) != len(set(value)):
            raise ValueError("Evidence references must be unique")
        return value


class FinancialCalculation(BaseModel):
    total_allocated: Decimal
    remaining_treasury: Decimal
    treasury_utilization: Decimal
    borrower_shortfalls: dict[str, Decimal]


class FinancialDraft(BaseModel):
    id: UUID
    team_id: UUID
    scenario_id: UUID
    content_version_id: UUID
    allocations: dict[str, Decimal]
    justification: str
    evidence_references: list[UUID]
    revision: int
    updated_at: datetime
    calculations: FinancialCalculation


class FinancialFinalize(BaseModel):
    idempotency_key: UUID
    expected_revision: int = Field(ge=1)


class LoanLine(BaseModel):
    borrower_id: UUID
    borrower_key: str
    requested_amount: Decimal
    approved_amount: Decimal
    shortfall: Decimal


class LoanContract(BaseModel):
    id: UUID
    team_id: UUID
    scenario_id: UUID
    content_version_id: UUID
    draft_revision: int
    currency_unit: str
    treasury_amount: Decimal
    total_allocated: Decimal
    remaining_treasury: Decimal
    treasury_utilization: Decimal
    justification: str
    evidence_references: list[UUID]
    evaluation_status: Literal["pending"]
    finalized_at: datetime
    lines: list[LoanLine]
    baseline_id: UUID
