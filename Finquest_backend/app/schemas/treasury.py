from datetime import datetime
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class ToolSummary(BaseModel):
    id: UUID
    key: str
    title: str
    status: Literal["available", "locked", "unreleased"]
    interaction_type: str | None = None
    description: str | None = None
    icon_key: str | None = None
    content_version: int | None = None
    capabilities: list[str] = Field(default_factory=list)
    available_actions: list[str] = Field(default_factory=list)


class ToolRegistry(BaseModel):
    scenario_id: UUID
    content_version_id: UUID
    content_version: int
    tools: list[ToolSummary]


class ToolData(BaseModel):
    tool_id: UUID
    tool_key: str
    scenario_id: UUID
    content_version_id: UUID
    content_version: int
    subject_id: str | None = None
    data: dict[str, Any]
    evidence_references: list[UUID] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class AnalysisRequest(BaseModel):
    borrower_key: str = Field(min_length=1, max_length=100)
    inputs: dict[str, Decimal] = Field(default_factory=dict)

    @field_validator("inputs")
    @classmethod
    def bounded_inputs(cls, value: dict[str, Decimal]):
        if len(value) > 30:
            raise ValueError("Too many analysis inputs")
        return value


class NoteCreate(BaseModel):
    tool_key: str = Field(min_length=1, max_length=64)
    subject_key: str | None = Field(default=None, max_length=100)
    observation: str = Field(min_length=1, max_length=10000)
    evidence_references: list[UUID] = Field(default_factory=list, max_length=50)

    @field_validator("evidence_references")
    @classmethod
    def unique_evidence(cls, value: list[UUID]):
        if len(value) != len(set(value)):
            raise ValueError("Evidence references must be unique")
        return value


class NoteUpdate(BaseModel):
    observation: str = Field(min_length=1, max_length=10000)
    evidence_references: list[UUID] = Field(default_factory=list, max_length=50)
    expected_revision: int = Field(ge=1)

    _unique = field_validator("evidence_references")(NoteCreate.unique_evidence.__func__)


class InvestigationNote(BaseModel):
    id: UUID
    team_id: UUID
    scenario_id: UUID
    content_version_id: UUID
    tool_key: str
    subject_key: str | None
    observation: str
    evidence_references: list[UUID]
    author_user_id: UUID
    revision: int
    created_at: datetime
    updated_at: datetime


class StrategyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    allocations: dict[str, Decimal] = Field(default_factory=dict)
    assumptions: dict[str, Any] = Field(default_factory=dict)

    @field_validator("allocations", "assumptions")
    @classmethod
    def bounded_mapping(cls, value: dict):
        if len(value) > 100:
            raise ValueError("Too many strategy fields")
        return value


class StrategyUpdate(StrategyCreate):
    expected_revision: int = Field(ge=1)


class StrategyRecord(BaseModel):
    id: UUID
    team_id: UUID
    scenario_id: UUID
    content_version_id: UUID
    name: str
    allocations: dict[str, Decimal]
    assumptions: dict[str, Any]
    calculations: dict[str, Any]
    revision: int
    created_at: datetime
    updated_at: datetime


class StrategyCompare(BaseModel):
    strategy_ids: list[UUID] = Field(min_length=2, max_length=5)

    @field_validator("strategy_ids")
    @classmethod
    def unique_ids(cls, value: list[UUID]):
        if len(value) != len(set(value)):
            raise ValueError("Strategy IDs must be unique")
        return value


class StrategyRestore(BaseModel):
    expected_strategy_revision: int = Field(ge=1)
    expected_draft_revision: int | None = Field(default=None, ge=1)


class HearingAsk(BaseModel):
    idempotency_key: UUID


class AuditProgressUpdate(BaseModel):
    response: Literal["unreviewed", "confirmed", "concern", "not_applicable"]
    finding: str = Field(default="", max_length=5000)
    evidence_references: list[UUID] = Field(default_factory=list, max_length=20)
    expected_revision: int | None = Field(default=None, ge=1)


class ClueRead(BaseModel):
    idempotency_key: UUID


class ToolReceiptCreate(BaseModel):
    action: Literal["opened", "viewed", "reviewed"]
    subject_key: str = Field(default="", max_length=100)
