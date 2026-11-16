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
    schema_version: str = "legacy"
    public_content: dict[str, Any] = Field(default_factory=dict)


class MatrixCalculations(BaseModel):
    fcf: str = ""
    maxPayment: str = ""
    paymentBurden: str = ""
    pd: str = ""
    lgd: str = ""
    ltv: str = ""
    ecl: str = ""
    expectedNetProfit: str = ""


class EvidenceCitation(BaseModel):
    document_id: str = Field(min_length=1, max_length=200)
    why: str = Field(default="", max_length=80)


class BorrowerDecision(BaseModel):
    borrower_id: str = Field(min_length=1, max_length=100)
    rejected: bool = False
    allocation: Decimal = Field(ge=0)
    annual_interest_rate: Decimal | None = None
    rate_confirmed: bool = False
    duration_months: Literal[3, 6, 9] | None = None
    compliance_assessment: Literal[
        "Eligible under the published policy",
        "Restricted under the published policy",
        "Insufficient evidence for a definitive conclusion",
    ] | None = None
    manual_calculations: MatrixCalculations = Field(default_factory=MatrixCalculations)
    recheck_flags: dict[str, bool] = Field(default_factory=dict)
    evidence_citations: list[EvidenceCitation] = Field(default_factory=list, max_length=42)
    evidence_pins: list[str] = Field(default_factory=list, max_length=42)
    attestation: str = Field(default="", max_length=500)
    # Written basis for the decision (amount, or why the loan is rejected).
    justification: str = Field(default="", max_length=600)
    saved: bool = False


class FinancialDraftUpdate(BaseModel):
    allocations: dict[str, Decimal] = Field(default_factory=dict)
    justification: str = Field(default="", max_length=20000)
    evidence_references: list[UUID] = Field(default_factory=list, max_length=50)
    expected_revision: int | None = Field(default=None, ge=1)
    decisions: list[BorrowerDecision] | None = Field(default=None, max_length=6)
    interface_state: dict[str, Any] = Field(default_factory=dict)
    graph_progress: dict[str, list[str]] = Field(default_factory=dict)
    scenario_version: int | None = Field(default=None, ge=1)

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
    decisions: list[BorrowerDecision] = Field(default_factory=list)
    interface_state: dict[str, Any] = Field(default_factory=dict)
    graph_progress: dict[str, list[str]] = Field(default_factory=dict)


class FinancialFinalize(BaseModel):
    idempotency_key: UUID
    expected_revision: int = Field(ge=1)


class LoanLine(BaseModel):
    borrower_id: UUID
    borrower_key: str
    requested_amount: Decimal
    approved_amount: Decimal
    shortfall: Decimal
    decision: Literal["APPROVED", "REJECTED"] = "APPROVED"
    annual_interest_rate: Decimal | None = None
    duration_months: int | None = None
    participant_calculations: dict[str, Any] = Field(default_factory=dict)
    authoritative_calculations: dict[str, Any] = Field(default_factory=dict)
    compliance_assessment: str | None = None
    evidence_citations: list[dict[str, Any]] = Field(default_factory=list)
    attestation: str = ""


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
    schema_version: str = "round2-contract-v1"
    ruleset_version: str = "legacy"
    receipt_code: str | None = None
    participant_decisions: list[dict[str, Any]] = Field(default_factory=list)
    portfolio_evaluation: dict[str, Any] = Field(default_factory=dict)


class RoundTwoSession(BaseModel):
    id: UUID
    team_id: UUID
    scenario_id: UUID
    content_version_id: UUID
    started_at: datetime
    ends_at: datetime
    status: Literal["active", "expired", "finalized"]
    server_now: datetime


class SealingAvailability(BaseModel):
    """Whether the published content can be sealed; never includes private data."""
    available: bool
    code: str | None = None
    message: str | None = None


class RoundTwoBootstrap(BaseModel):
    schema_version: Literal["round2-bootstrap-v1"] = "round2-bootstrap-v1"
    scenario: FinancialScenario
    session: RoundTwoSession
    draft: FinancialDraft
    contract: LoanContract | None = None
    sealing: SealingAvailability | None = None


class HandoffBorrower(BaseModel):
    borrowerId: str
    borrowerName: str
    decision: Literal["APPROVED", "REJECTED"]
    allocatedAmount: Decimal
    annualInterestRate: Decimal | None = None
    durationMonths: int | None = None
    monthlyInstalment: Decimal
    totalInterest: Decimal
    totalRepayment: Decimal | None = None
    outstandingBalance: Decimal | None = None
    adjustedPD: Decimal
    LGD: Decimal
    ECL: Decimal
    expectedNetProfit: Decimal


class RoundTwoHandoff(BaseModel):
    schemaVersion: Literal["round2-handoff-v1"] = "round2-handoff-v1"
    teamId: UUID
    round2SubmissionId: UUID
    scenarioVersion: int
    rulesetVersion: str
    totalAllocated: Decimal
    remainingTreasury: Decimal
    round2MaxAllocation: Decimal | None = None
    unusedRound2Allocation: Decimal | None = None
    approvedBorrowerCount: int
    rejectedBorrowerCount: int
    finalizedAt: datetime
    borrowers: list[HandoffBorrower]
    round3CarryForwardHint: dict[str, Any] | None = None


class RoundTwoResults(BaseModel):
    schema_version: Literal["round2-results-v1"] = "round2-results-v1"
    released_at: datetime
    receipt_code: str
    portfolio_evaluation: dict[str, Any]
    compliance_evaluation: dict[str, Any]
    scoring_evaluation: dict[str, Any]
