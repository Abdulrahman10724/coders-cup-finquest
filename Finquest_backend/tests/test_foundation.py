from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app


def settings(**kwargs):
    return Settings(_env_file=None, app_env="test", **kwargs)


def test_health_is_honest_and_contains_no_configuration():
    client = TestClient(create_app(settings(supabase_anon_key="do-not-expose")))
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "finquest-api", "api_version": "v1", "scope": "process-only"}
    assert "do-not-expose" not in response.text
    assert response.headers["cache-control"] == "no-store"
    UUID(response.headers["x-request-id"])


def test_unimplemented_routes_fail_closed_with_consistent_errors():
    client = TestClient(create_app(settings()))
    response = client.post("/api/v1/does-not-exist", json={"role": "organizer"})
    assert response.status_code == 404
    assert response.json()["error"]["request_id"] == response.headers["x-request-id"]


def test_competition_routes_require_verified_bearer_token():
    client = TestClient(create_app(settings()))
    response = client.get("/api/v1/me")
    assert response.status_code == 401
    assert response.json()["error"]["message"] == "A valid participant session is required."
    assert client.post("/api/v1/me/intro-complete").status_code == 401


def test_cors_rejects_unknown_origins():
    client = TestClient(create_app(settings()))
    assert client.get("/api/v1/health", headers={"Origin": "https://evil.example"}).headers.get("access-control-allow-origin") is None
    assert client.get("/api/v1/health", headers={"Origin": "http://localhost:3000"}).headers["access-control-allow-origin"] == "http://localhost:3000"


@pytest.mark.parametrize("origin", ["*", "https://*.example.com", "https://example.com/path", "https://user:pass@example.com"])
def test_unsafe_cors_configuration_rejected(origin):
    with pytest.raises(ValidationError):
        settings(allowed_origins=[origin])


def test_existing_environment_alias_and_secret_repr():
    config = settings(PUBLIC_SUPABASE_URL="https://example.supabase.co", supabase_service_role_key="private-key")
    assert str(config.supabase_url) == "https://example.supabase.co/"
    assert "private-key" not in repr(config)


def test_production_has_no_interactive_api_docs():
    client = TestClient(create_app(Settings(_env_file=None, app_env="production")))
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404
