from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.main import create_app
from app.core.config import Settings


class Result:
    def __init__(self, row):
        self.row = row

    def fetchone(self):
        return self.row


class AuthorityConnection:
    def __init__(self, row):
        self.row = row

    def execute(self, query, params):
        assert "organizer_roles" in query
        assert "team_members" in query
        assert params[0] == params[1]
        return Result(self.row)


@pytest.fixture
def authority_client():
    app = create_app(Settings(_env_file=None, app_env="test"))
    user = AuthenticatedUser(id=uuid4(), email="authority@example.test")
    app.dependency_overrides[get_current_user] = lambda: user

    def build(row):
        app.dependency_overrides[get_database] = lambda: AuthorityConnection(row)
        return TestClient(app)

    return build


def test_authority_resolves_admin_without_using_an_error_as_a_role(authority_client):
    response = authority_client({"admin_role": "super_admin", "participant": False}).get(
        "/api/v1/auth/authority"
    )
    assert response.status_code == 200
    assert response.json() == {
        "account_type": "admin", "destination": "/admin", "admin_role": "super_admin"
    }


def test_authority_resolves_active_participant(authority_client):
    response = authority_client({"admin_role": None, "participant": True}).get(
        "/api/v1/auth/authority"
    )
    assert response.status_code == 200
    assert response.json() == {
        "account_type": "participant", "destination": "/welcome", "admin_role": None
    }


def test_authority_rejects_unassigned_identity(authority_client):
    response = authority_client({"admin_role": None, "participant": False}).get(
        "/api/v1/auth/authority"
    )
    assert response.status_code == 403
    assert response.json()["error"]["message"] == "This account has no active FinQuest authority."


def test_authority_requires_a_verified_session():
    client = TestClient(create_app(Settings(_env_file=None, app_env="test")))
    response = client.get("/api/v1/auth/authority")
    assert response.status_code == 401

