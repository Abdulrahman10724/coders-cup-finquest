"""Request bodies for borrower negotiation. Hidden state and scores are not accepted."""

from datetime import date
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ChoiceSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    choice_id: str = Field(min_length=1, max_length=80)


class QuestionSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question_id: str = Field(min_length=1, max_length=80)


class OfferSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    total_repayment: Decimal = Field(gt=0)
    immediate_payment: Decimal = Field(ge=0)
    installment_amount: Decimal = Field(ge=0)
    installment_count: int = Field(ge=0, le=12)
    first_payment_date: date | None = None


class AssignmentSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    team_id: UUID
    borrower_id: str = Field(min_length=1, max_length=80)


class LoanImportSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    team_id: UUID
    borrower_id: str = Field(min_length=1, max_length=80)
    outstanding_balance: Decimal = Field(gt=0)
    original_disbursed_amount: Decimal | None = Field(default=None, ge=0)
