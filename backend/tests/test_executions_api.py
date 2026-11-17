from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.api.v1.executions import execution_repository, round_one_access
from app.core.config import Settings
from app.core import security
from app.main import create_app
from supabase_auth.errors import AuthApiError


def settings(**kwargs):
    return Settings(_env_file=None, app_env="test", **kwargs)


def record(status="queued"):
    return {
        "execution_id": uuid4(), "challenge_id": uuid4(), "round_id": uuid4(),
        "status": status, "runtime": "python", "runtime_identifier": "test-runtime",
        "created_at": datetime.now(timezone.utc), "claimed_at": None, "started_at": None,
        "finished_at": None, "cancel_requested": False, "error_category": None, "datasets": [],
    }


class FakeRepository:
    def __init__(self, error: HTTPException | None = None):
        self.error = error
        self.created = record()

    def create(self, _payload):
        if self.error:
            raise self.error
        return self.created

    def get(self, _execution_id):
        if self.error:
            raise self.error
        return self.created

    def history(self, *, challenge_id, limit, offset):
        return {"items": [self.created], "limit": limit, "offset": offset, "total": 1}

    def result(self, _execution_id):
        if self.error:
            raise self.error
        raise HTTPException(409, "Execution result is not available while the job is active.")

    def cancel(self, _execution_id):
        if self.error:
            raise self.error
        self.created = {**self.created, "status": "cancelled", "finished_at": datetime.now(timezone.utc)}
        return self.created

    def readiness(self):
        return {"available": False, "runtime_identifier": "test-runtime", "ready_workers": 0, "last_heartbeat_at": None}

    def artifact_download(self, _execution_id, _artifact_id):
        if self.error:
            raise self.error
        return {"url": "https://storage.example/signed", "expires_in": 60, "filename": "summary.csv"}


def client_with(repo: FakeRepository) -> TestClient:
    app = create_app(settings())
    app.dependency_overrides[execution_repository] = lambda: repo
    app.dependency_overrides[round_one_access] = lambda: None
    return TestClient(app)


def valid_payload():
    return {"challenge_id": str(uuid4()), "language": "python", "source_code": "print('vault')", "dataset_ids": []}


def test_execution_api_requires_authentication_without_overrides():
    client = TestClient(create_app(settings()))
    assert client.post("/api/v1/executions", json=valid_payload()).status_code == 401


def test_execution_api_rejects_invalid_bearer_token(monkeypatch):
    class Auth:
        def get_user(self, _token): raise AuthApiError("invalid JWT", 401, None)
    class Supabase: auth = Auth()
    monkeypatch.setattr(security, "_auth_client", lambda _url, _key: Supabase())
    client = TestClient(create_app(settings(supabase_url="https://example.supabase.co", supabase_anon_key="public")))
    response = client.post("/api/v1/executions", json=valid_payload(), headers={"Authorization": "Bearer invalid"})
    assert response.status_code == 401


def test_valid_job_is_queued_asynchronously_with_202():
    response = client_with(FakeRepository()).post("/api/v1/executions", json=valid_payload())
    assert response.status_code == 202
    assert response.json()["status"] == "queued"
    assert response.json()["runtime"] == "python"


def test_language_and_utf8_source_limits_are_validated():
    client = client_with(FakeRepository())
    bad_language = {**valid_payload(), "language": "javascript"}
    assert client.post("/api/v1/executions", json=bad_language).status_code == 422
    oversized = {**valid_payload(), "source_code": "£" * 40000}
    assert client.post("/api/v1/executions", json=oversized).status_code == 422


def test_authorization_and_concurrency_failures_use_controlled_errors():
    for code, message in [
        (404, "Challenge not found or not released."),
        (403, "This challenge is locked."),
        (404, "A requested dataset is not authorized for this challenge."),
        (429, "This team already has an active execution job."),
        (404, "Execution job not found."),
    ]:
        response = client_with(FakeRepository(HTTPException(code, message))).post(
            "/api/v1/executions", json=valid_payload(),
        )
        assert response.status_code == code
        assert response.json()["error"]["message"] == message


def test_pending_results_history_readiness_and_cancel_contracts():
    repo = FakeRepository()
    client = client_with(repo)
    execution_id = repo.created["execution_id"]
    assert client.get(f"/api/v1/executions/{execution_id}/result").status_code == 409
    history = client.get("/api/v1/executions?limit=1&offset=0")
    assert history.status_code == 200 and history.json()["total"] == 1
    readiness = client.get("/api/v1/executions/readiness")
    assert readiness.status_code == 200 and readiness.json()["available"] is False
    cancelled = client.post(f"/api/v1/executions/{execution_id}/cancel")
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "cancelled"


def test_artifact_download_contract_is_execution_scoped():
    repo = FakeRepository()
    response = client_with(repo).post(
        f"/api/v1/executions/{repo.created['execution_id']}/artifacts/{uuid4()}/download-url"
    )
    assert response.status_code == 200
    assert response.json() == {
        "url": "https://storage.example/signed", "expires_in": 60, "filename": "summary.csv",
    }
