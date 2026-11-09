from datetime import datetime
from typing import Any, Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, Field, field_validator


RoundState = Literal["upcoming", "locked", "active", "completed", "closed"]


class Profile(BaseModel):
    user_id: UUID
    email: str | None = None
    display_name: str
    intro_completed_at: datetime | None = None


class TeamMember(BaseModel):
    user_id: UUID
    display_name: str
    role: Literal["member", "captain"]


class Team(BaseModel):
    id: UUID
    name: str
    status: str
    role: str
    members: list[TeamMember] = []


class MeResponse(BaseModel):
    profile: Profile
    team: Team
    server_time: datetime


class RoundSummary(BaseModel):
    id: UUID
    slug: str
    title: str
    sequence: int
    state: RoundState
    starts_at: datetime | None
    ends_at: datetime | None
    story_summary: str
    objective: str
    challenge_count: int = 0
    submitted_count: int = 0


class ChallengeSummary(BaseModel):
    id: UUID
    slug: str
    round_id: UUID
    title: str
    description: str
    provider: str
    briefing: str
    deliverables: list[str]
    evaluation_criteria: list[str]
    configuration: dict[str, Any]
    dataset_id: UUID | None
    deadline: datetime | None
    submission_status: str | None = None


class RoundDetail(RoundSummary):
    challenges: list[ChallengeSummary]


class DatasetSummary(BaseModel):
    id: UUID
    name: str
    round_id: UUID
    round_title: str
    challenge_id: UUID | None = None
    description: str
    original_filename: str
    media_type: str
    size_bytes: int | None
    row_count: int | None
    column_count: int | None


class DatasetPreview(BaseModel):
    dataset: DatasetSummary
    columns: list[str]
    rows: list[dict[str, str | None]]
    offset: int
    limit: int
    returned: int
    total_rows: int | None


class SignedDownload(BaseModel):
    url: str
    expires_in: int = 60
    filename: str


class DraftUpdate(BaseModel):
    structured_answer: dict[str, Any] = Field(default_factory=dict)
    code: str | None = Field(default=None, max_length=100000)
    expected_revision: int | None = Field(default=None, ge=1)


class FinalizeRequest(BaseModel):
    idempotency_key: UUID = Field(default_factory=uuid4)


class SubmissionFile(BaseModel):
    id: UUID
    original_filename: str
    media_type: str
    size_bytes: int
    created_at: datetime


class SubmissionRecord(BaseModel):
    id: UUID
    challenge_id: UUID
    challenge_title: str
    version: int
    status: str
    structured_answer: dict[str, Any]
    submitted_at: datetime
    files: list[SubmissionFile] = []


class SubmissionDraft(BaseModel):
    id: UUID
    challenge_id: UUID
    challenge_title: str
    structured_answer: dict[str, Any]
    code: str | None
    revision: int
    updated_at: datetime
    files: list[SubmissionFile] = []


class SubmissionsResponse(BaseModel):
    drafts: list[SubmissionDraft]
    submissions: list[SubmissionRecord]


class StoryEvent(BaseModel):
    id: UUID
    round_id: UUID | None
    event_type: str
    title: str
    content: str
    speaker: str
    visibility: str
    published_at: datetime
    read_at: datetime | None


class UploadReceipt(BaseModel):
    id: UUID
    original_filename: str
    media_type: str
    size_bytes: int
    sha256: str
    created_at: datetime


class ReadReceipt(BaseModel):
    event_id: UUID
    read_at: datetime


class ApiMessage(BaseModel):
    message: str


class IntroStatus(BaseModel):
    intro_completed_at: datetime


class PreviewQuery(BaseModel):
    offset: int = Field(default=0, ge=0)
    limit: int = Field(default=25, ge=1, le=100)


class Filename:
    allowed = {".py", ".ipynb", ".csv", ".pdf"}

    @staticmethod
    def clean(value: str) -> str:
        name = value.rsplit("/", 1)[-1].rsplit("\\", 1)[-1].strip()
        if not name or len(name) > 180:
            raise ValueError("Invalid filename")
        return name
