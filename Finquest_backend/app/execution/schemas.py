from datetime import datetime
from enum import StrEnum
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class ExecutionStatus(StrEnum):
    queued = "queued"
    preparing = "preparing"
    running = "running"
    succeeded = "succeeded"
    failed = "failed"
    timed_out = "timed_out"
    cancelled = "cancelled"
    infrastructure_error = "infrastructure_error"


TERMINAL_STATUSES = {
    ExecutionStatus.succeeded, ExecutionStatus.failed, ExecutionStatus.timed_out,
    ExecutionStatus.cancelled, ExecutionStatus.infrastructure_error,
}


class ExecutionCreate(BaseModel):
    challenge_id: UUID
    language: Literal["python"]
    source_code: str = Field(min_length=1, max_length=65536)
    dataset_ids: list[UUID] = Field(default_factory=list, max_length=10)

    @field_validator("source_code")
    @classmethod
    def source_is_utf8_and_bounded(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 65536:
            raise ValueError("Source code exceeds 64 KB")
        return value

    @field_validator("dataset_ids")
    @classmethod
    def datasets_are_unique(cls, value: list[UUID]) -> list[UUID]:
        if len(set(value)) != len(value):
            raise ValueError("Dataset IDs must be unique")
        return value


class ExecutionDataset(BaseModel):
    id: UUID
    alias: str
    path: str


class ExecutionRecord(BaseModel):
    execution_id: UUID
    challenge_id: UUID
    round_id: UUID
    status: ExecutionStatus
    runtime: Literal["python"] = "python"
    runtime_identifier: str
    created_at: datetime
    claimed_at: datetime | None = None
    started_at: datetime | None = None
    finished_at: datetime | None = None
    cancel_requested: bool = False
    error_category: str | None = None
    datasets: list[ExecutionDataset] = Field(default_factory=list)


class ArtifactMetadata(BaseModel):
    id: UUID
    filename: str
    media_type: str
    size_bytes: int
    sha256: str


class ArtifactDownload(BaseModel):
    url: str
    expires_in: int = 60
    filename: str


class ExecutionResult(BaseModel):
    execution_id: UUID
    status: ExecutionStatus
    stdout: str
    stderr: str
    exit_code: int | None
    duration_ms: int
    runtime_identifier: str
    output_truncated: bool
    resource_usage: dict[str, Any]
    error_category: str | None = None
    artifacts: list[ArtifactMetadata] = Field(default_factory=list)


class ExecutionHistory(BaseModel):
    items: list[ExecutionRecord]
    limit: int
    offset: int
    total: int


class ExecutionReadiness(BaseModel):
    available: bool
    runtime_identifier: str
    ready_workers: int
    last_heartbeat_at: datetime | None = None


class WorkbenchExportedFile(BaseModel):
    filename: str
    media_type: str
    size_bytes: int
    sha256: str
    row_count: int = 0
    content: str


class WorkbenchRunRequest(BaseModel):
    challenge_id: UUID | None = None
    language: Literal["python"] = "python"
    source_code: str = Field(min_length=1, max_length=65536)
    dataset_ids: list[UUID] = Field(default_factory=list, max_length=10)

    @field_validator("source_code")
    @classmethod
    def source_is_utf8_and_bounded(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 65536:
            raise ValueError("Source code exceeds 64 KB")
        return value


class WorkbenchRunResponse(BaseModel):
    execution_id: UUID
    status: ExecutionStatus
    stdout: str
    stderr: str
    exit_code: int | None
    duration_ms: int
    runtime_identifier: str
    output_truncated: bool
    error_category: str | None = None
    exported_files: list[WorkbenchExportedFile] = Field(default_factory=list)
