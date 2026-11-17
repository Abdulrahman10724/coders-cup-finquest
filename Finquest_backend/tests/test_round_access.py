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
    def __init__(self, *, round_one_complete: bool, round_two_complete: bool, assigned: bool = True,
                 round_three_complete: bool = False):
        self.round_one_complete = round_one_complete
        self.round_two_complete = round_two_complete
        self.round_three_complete = round_three_complete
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
        if "round3_asset_liquidation_evaluations" in normalized:
            return Result({"complete": self.round_three_complete})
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


@pytest.mark.parametrize(
    ("r1", "r2", "requested", "allowed", "redirect_path"),
    [
        (False, False, 1, True, "/round-1"),
        (False, False, 2, False, "/round-1"),
        (False, False, 3, False, "/round-1"),
        (True, False, 1, False, "/round-2"),
        (True, False, 2, True, "/round-2"),
        (True, False, 3, False, "/round-2"),
        (True, True, 1, False, "/round-3"),
        (True, True, 2, False, "/round-3"),
        (True, True, 3, True, "/round-3"),
    ],
)
@pytest.mark.parametrize("test_mode", [False, True])
def test_team_plays_only_its_current_round(r1, r2, requested, allowed, redirect_path, test_mode):
    access, connection = service(test_mode=test_mode, r1=r1, r2=r2)

    decision = access.decision(requested)

    assert decision.can_access is allowed
    assert decision.progression_enforced is True
    assert decision.redirect_path == redirect_path
    assert all(statement.lower().startswith("select") for statement in connection.statements)


def test_completed_round_is_sealed_with_a_clear_message():
    access, _ = service(test_mode=False, r1=True, r2=True)

    with pytest.raises(HTTPException) as exc:
        access.require(1)

    assert exc.value.status_code == 403
    assert exc.value.detail["redirect_path"] == "/round-3"
    assert "sealed" in exc.value.detail["message"]


def test_read_only_handoff_rule_allows_earlier_round_data_only():
    access, _ = service(test_mode=False, r1=True, r2=True)
    assert access.decision(2, also_after=True).can_access is True
    early, _ = service(test_mode=False, r1=True, r2=False)
    assert early.decision(3, also_after=True).can_access is False


def test_locked_api_request_returns_current_authoritative_route():
    access, _ = service(test_mode=False, r1=True, r2=False)

    with pytest.raises(HTTPException) as exc:
        access.require(3)

    assert exc.value.status_code == 403
    assert exc.value.detail["code"] == "ROUND_SEQUENCE_LOCKED"
    assert exc.value.detail["redirect_path"] == "/round-2"


def test_active_team_membership_is_required():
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


def _client(r1: bool, r2: bool):
    config = Settings(_env_file=None, app_env="test", round_access_test_mode=False)
    connection = AccessConnection(round_one_complete=r1, round_two_complete=r2)
    user = AuthenticatedUser(id=uuid4(), email="participant@example.test")
    application = create_app(config)
    application.dependency_overrides[get_settings] = lambda: config
    application.dependency_overrides[get_current_user] = lambda: user
    application.dependency_overrides[get_database] = lambda: connection
    return TestClient(application)


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("get", "/api/v1/datasets", None),
        ("put", f"/api/v1/submissions/{uuid4()}/draft", {"structured_answer": {}, "code": ""}),
        ("post", f"/api/v1/submissions/{uuid4()}/finalize", {"idempotency_key": "k" * 16}),
        ("post", "/api/v1/executions/workbench-run", {"language": "python", "source_code": "print(1)"}),
        ("get", "/api/v1/round-2/scenario", None),
    ],
)
def test_sealed_round_apis_refuse_a_team_in_round_three(method, path, body):
    response = getattr(_client(True, True), method)(path, **({"json": body} if body is not None else {}))

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "ROUND_SEQUENCE_LOCKED"


def test_round_two_handoff_is_for_round_three_only():
    assert _client(True, False).get("/api/v1/round-2/handoff").status_code == 403


@pytest.mark.parametrize("sealed", [False, True])
def test_round_three_completion_is_reported_from_the_sealed_treasury_statement(sealed):
    connection = AccessConnection(round_one_complete=True, round_two_complete=True, round_three_complete=sealed)
    settings = Settings(_env_file=None, app_env="test", round_access_test_mode=False)
    access = RoundAccessService(connection, AuthenticatedUser(id=uuid4(), email="p@example.test"), settings)
    decision = access.decision(3)
    assert decision.current_allowed_round == 3 and decision.can_access is True
    assert decision.round3_complete is sealed


def test_round_three_is_never_complete_before_the_team_reaches_it():
    access, connection = service(test_mode=False, r1=True, r2=False)
    assert access.decision(2).round3_complete is False
    assert not any("round3_asset_liquidation_evaluations" in sql for sql in connection.statements)
