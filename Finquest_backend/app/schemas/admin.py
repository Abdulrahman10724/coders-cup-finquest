from datetime import datetime
import re
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

AdminRole = Literal["super_admin", "organizer", "judge", "support"]
RoundRuntimeState = Literal["locked", "scheduled", "open", "paused", "closed"]


class AdminIdentity(BaseModel):
    user_id: UUID
    email: str | None
    role: AdminRole


class TeamMemberInput(BaseModel):
    display_name: str = Field(min_length=1, max_length=100)
    designation: Literal["captain", "member"] = "member"
    contact_email: str | None = Field(default=None, max_length=254)


class TeamCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    login_id: str = Field(min_length=2, max_length=50)
    password: str | None = None
    members: list[TeamMemberInput] = Field(min_length=1, max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        return value.strip()

    @field_validator("login_id")
    @classmethod
    def clean_login_id(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not re.fullmatch(r"[a-z0-9][a-z0-9_-]{1,49}", cleaned):
            raise ValueError(
                "Login ID must be 2-50 lowercase letters, numbers, underscores, or hyphens "
                "and must start with a letter or number."
            )
        return cleaned

    @model_validator(mode="after")
    def one_captain(self):
        if sum(item.designation == "captain" for item in self.members) != 1:
            raise ValueError("Exactly one roster member must be the captain.")
        return self


class CredentialIssue(BaseModel):
    team_id: UUID
    team_name: str
    login_id: str
    temporary_password: str
    login_url: str


class CredentialResetRequest(BaseModel):
    password: str | None = Field(default=None, max_length=128)

    @field_validator("password")
    @classmethod
    def clean_password(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if len(cleaned) < 6:
            raise ValueError("Password must be at least 6 characters long.")
        return cleaned


class TeamAdminSummary(BaseModel):
    id: UUID
    name: str
    status: str
    login_id: str | None = None
    login_status: str | None = None
    team_password: str | None = None
    captain: str | None = None
    member_count: int = 0
    round_1_status: str
    round_2_status: str
    round_3_status: str
    round_1_score: float | None = None
    round_2_score: float | None = None
    round_3_score: float | None = None
    total_score: float | None = None
    last_activity_at: datetime | None = None


class ScheduleRoundInput(BaseModel):
    round_id: UUID
    allocated_minutes: int = Field(gt=0, le=120)


class ScheduleWrite(BaseModel):
    rounds: list[ScheduleRoundInput] = Field(min_length=3, max_length=3)
    expected_revision: int | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def validate_total(self):
        if len({item.round_id for item in self.rounds}) != 3:
            raise ValueError("The schedule must contain each round exactly once.")
        if sum(item.allocated_minutes for item in self.rounds) != 120:
            raise ValueError("Initial round allocations must total exactly 120 minutes.")
        return self


class RoundControlCommand(BaseModel):
    action: Literal["schedule", "open", "start", "pause", "resume", "lock", "unlock", "close", "extend"]
    expected_revision: int = Field(gt=0)
    reason: str = Field(min_length=3, max_length=500)
    extension_minutes: int | None = Field(default=None, gt=0, le=180)

    @model_validator(mode="after")
    def extension_only(self):
        if self.action == "extend" and self.extension_minutes is None:
            raise ValueError("extension_minutes is required for an extension.")
        if self.action != "extend" and self.extension_minutes is not None:
            raise ValueError("extension_minutes is only valid for an extension.")
        return self


class CompetitionTimerCommand(BaseModel):
    action: Literal["start", "pause", "resume", "lock", "unlock", "close", "extend", "reset"]
    expected_revision: int | None = Field(default=None, ge=0)
    reason: str = Field(default="Authorized competition timer operation", min_length=3, max_length=500)
    extension_minutes: int | None = Field(default=None, gt=0, le=180)
    duration_minutes: int | None = Field(default=None, ge=15, le=720)

    @model_validator(mode="after")
    def validate_extension(self):
        if self.action == "extend" and self.extension_minutes is None:
            raise ValueError("extension_minutes is required for an extension.")
        if self.action != "extend" and self.extension_minutes is not None:
            raise ValueError("extension_minutes is only valid for an extension.")
        return self


class RoundSwitchCommand(BaseModel):
    round_sequence: Literal[1, 2, 3]
    reason: str = Field(default="Quick round switch by administrator", min_length=3, max_length=500)


class ScoreReconciliationRequest(BaseModel):
    apply: bool = False


class LeaderboardTeamRow(BaseModel):
    rank: int
    team_id: UUID
    team_name: str
    login_id: str | None = None
    status: str
    round_1_score: float | None = None
    round_2_score: float | None = None
    round_2_rank: int | None = None
    round_2_ranking_status: str | None = None
    round_2_expected_net_profit: str | float | None = None
    round_2_total_ecl: str | float | None = None
    round_2_remaining_treasury: str | float | None = None
    round_2_scoring_version: str | None = None
    round_3_score: float | None = None
    round_1_status: str = "not_started"
    round_2_status: str = "not_started"
    round_3_status: str = "not_started"
    total_score: float = 0.0
    completed_rounds: int = 0


class AnnouncementCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    content: str = Field(min_length=3, max_length=5000)
    round_id: UUID | None = None


class EvaluationWrite(BaseModel):
    scores: dict[str, str]
    comments: str = Field(default="", max_length=5000)
    expected_revision: int | None = Field(default=None, gt=0)
    submit: bool = False


class TeamStatusWrite(BaseModel):
    status: Literal["active", "suspended"]
    reason: str = Field(min_length=3, max_length=500)
