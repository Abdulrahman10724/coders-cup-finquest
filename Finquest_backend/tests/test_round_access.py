from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.core.config import get_settings
from app.core.database import get_database
from app.core.security import AuthenticatedUser
from app.core.security import get_current_user
from app.main import create_app
from app.services.round_access import RoundAccessService


class Result:
    def __init__(self, row):
        self.row = row

    def fetchone(self):
        return self.row


class AccessConnection:
    def __init__(self, *, round_one_complete: bool, round_two_complete: bool, assigned: bool = True):
        self.round_one_complete = round_one_complete
        self.round_two_complete = round_two_complete
        self.assigned = assigned
        self.statements: list[str] = []

    def execute(self, sql, params=()):
        normalized = " ".join(sql.split())
        self.statements.append(normalized)
        if "from public.team_members" in normalized:
            return Result({"team_id": uuid4()} if self.assigned else None)
        if "challenge_count" in normalized:
            return Result({
                "challenge_count": 1,
                "completed_count": 1 if self.round_one_complete else 0,
            })
        if "from public.loan_contracts" in normalized:
            return Result({"complete": self.round_two_complete})
        raise AssertionError(f"Unexpected SQL: {normalized}")


def service(*, test_mode: bool, r1: bool, r2: bool, assigned: bool = True):
    connection = AccessConnection(
        round_one_complete=r1,
        round_two_complete=r2,
        assigned=assigned,
    )
    settings = Settings(
        _env_file=None,
        app_env="test",
        round_access_test_mode=test_mode,
    )
    user = AuthenticatedUser(id=uuid4(), email="participant@example.test")
    return RoundAccessService(connection, user, settings), connection


@pytest.mark.parametrize("requested", [1, 2, 3])
def test_testing_mode_allows_every_round_without_writing_progress(requested):
    access, connection = service(test_mode=True, r1=False, r2=False)

    decision = access.require(requested)

    assert decision.can_access is True
    assert decision.progression_enforced is False
    assert decision.current_allowed_round == 1
    assert all(statement.lower().startswith("select") for statement in connection.statements)


@pytest.mark.parametrize(
    ("r1", "r2", "requested", "allowed", "redirect_path"),
    [
        (False, False, 1, True, "/round-1"),
        (False, False, 2, False, "/round-1"),
        (False, False, 3, False, "/round-1"),
        (True, False, 2, True, "/round-2"),
        (True, False, 3, False, "/round-2"),
        (True, True, 3, True, "/round-3"),
        (True, True, 1, True, "/round-3"),
    ],
)
def test_competition_mode_enforces_authoritative_sequence(r1, r2, requested, allowed, redirect_path):
    access, _ = service(test_mode=False, r1=r1, r2=r2)

    decision = access.decision(requested)

    assert decision.can_access is allowed
    assert decision.progression_enforced is True
    assert decision.redirect_path == redirect_path


def test_locked_api_request_returns_current_authoritative_route():
    access, _ = service(test_mode=False, r1=True, r2=False)

    with pytest.raises(HTTPException) as exc:
        access.require(3)

    assert exc.value.status_code == 403
    assert exc.value.detail["code"] == "ROUND_SEQUENCE_LOCKED"
    assert exc.value.detail["redirect_path"] == "/round-2"


def test_active_team_membership_remains_required_in_testing_mode():
    access, _ = service(test_mode=True, r1=False, r2=False, assigned=False)

    with pytest.raises(HTTPException) as exc:
        access.require(3)

    assert exc.value.status_code == 403


def test_test_mode_cannot_be_enabled_in_production():
    with pytest.raises(ValidationError, match="ROUND_ACCESS_TEST_MODE"):
        Settings(_env_file=None, app_env="production", round_access_test_mode=True)


@pytest.mark.parametrize("path", ["/api/v1/round-2/scenario", "/api/v1/round-3/scenario"])
def test_direct_gameplay_api_requests_cannot_bypass_competition_progression(path):
    config = Settings(_env_file=None, app_env="test", round_access_test_mode=False)
    connection = AccessConnection(round_one_complete=False, round_two_complete=False)
    user = AuthenticatedUser(id=uuid4(), email="participant@example.test")
    application = create_app(config)
    application.dependency_overrides[get_settings] = lambda: config
    application.dependency_overrides[get_current_user] = lambda: user
    application.dependency_overrides[get_database] = lambda: connection

    response = TestClient(application).get(path)

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "ROUND_SEQUENCE_LOCKED"
