from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.core.security import AuthenticatedUser
from app.main import create_app
from app.repositories.admin import AdminRepository
from app.schemas.admin import RoundControlCommand, ScheduleWrite, TeamCreate
from app.services.credentials import generate_temporary_password, team_auth_email


class NoopConnection:
    pass


def test_generated_password_is_strong_and_not_derived_from_login():
    first = generate_temporary_password()
    second = generate_temporary_password()
    assert first != second
    assert len(first) == 20
    assert any(c.islower() for c in first)
    assert any(c.isupper() for c in first)
    assert any(c.isdigit() for c in first)
    assert any(not c.isalnum() for c in first)
    assert team_auth_email("team-phoenix") == "team-phoenix@teams.finquest.invalid"


def test_team_registration_requires_one_captain_and_safe_login_id():
    valid = TeamCreate(name="Team Phoenix", login_id="team-phoenix", members=[
        {"display_name": "Captain", "designation": "captain"},
        {"display_name": "Member", "designation": "member"},
    ])
    assert len(valid.members) == 2
    with pytest.raises(ValidationError):
        TeamCreate(name="Team", login_id="Bad Login", members=[{"display_name": "A", "designation": "captain"}])
    with pytest.raises(ValidationError, match="Exactly one"):
        TeamCreate(name="Team", login_id="team-safe", members=[{"display_name": "A", "designation": "member"}])


def test_schedule_requires_exactly_120_minutes_and_three_rounds():
    ids = [uuid4() for _ in range(3)]
    schedule = ScheduleWrite(rounds=[{"round_id": value, "allocated_minutes": 40} for value in ids])
    assert sum(item.allocated_minutes for item in schedule.rounds) == 120
    with pytest.raises(ValidationError, match="120"):
        ScheduleWrite(rounds=[{"round_id": value, "allocated_minutes": 30} for value in ids])


def test_extension_command_requires_minutes_and_reason():
    assert RoundControlCommand(action="extend", expected_revision=1, reason="Network outage", extension_minutes=5)
    assert RoundControlCommand(action="unlock", expected_revision=2, reason="Authorized reopening")
    with pytest.raises(ValidationError):
        RoundControlCommand(action="extend", expected_revision=1, reason="Network outage")


def test_admin_permission_matrix_denies_judge_round_control():
    repo = AdminRepository(NoopConnection(), AuthenticatedUser(id=uuid4(), email="judge@example.test"), "judge")
    with pytest.raises(HTTPException) as caught:
        repo.require("rounds.write")
    assert caught.value.status_code == 403
    repo.require("submissions.read")


def test_admin_routes_require_a_verified_session():
    client = TestClient(create_app(Settings(_env_file=None, app_env="test")))
    response = client.get("/api/v1/admin/me")
    assert response.status_code == 401
    assert "participant session" in response.json()["error"]["message"]


class Result:
    def fetchall(self): return []


class RecordingConnection:
    def __init__(self): self.sql = []
    def execute(self, query, _params=None): self.sql.append(query); return Result()


def test_team_projection_uses_current_round3_schema():
    connection = RecordingConnection()
    repo = AdminRepository(connection, AuthenticatedUser(id=uuid4(), email="admin@example.test"), "super_admin")
    assert repo.teams() == []
    query = connection.sql[-1]
    assert "turn_status='finalized'" in query
    assert "gs.status" not in query


def test_rubric_scores_are_server_validated():
    categories = [{"key": "analysis", "max_score": "10"}, {"key": "evidence", "max_score": "5"}]
    assert AdminRepository._validate_scores(categories, {"analysis": "8.5", "evidence": "5"}) == {
        "analysis": "8.5", "evidence": "5",
    }
    with pytest.raises(HTTPException) as caught:
        AdminRepository._validate_scores(categories, {"analysis": "11", "evidence": "5"})
    assert caught.value.status_code == 422
