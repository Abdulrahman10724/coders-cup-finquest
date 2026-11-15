from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException
import pytest

from app.core.config import Settings
from app.core.security import AuthenticatedUser
from app.execution.repository import ExecutionRepository
from app.execution.schemas import ExecutionCreate


class Result:
    def __init__(self, one=None, many=None, rowcount=1):
        self.one, self.many, self.rowcount = one, many or [], rowcount

    def fetchone(self): return self.one
    def fetchall(self): return self.many


class Connection:
    def __init__(self, *, active=0, dataset=None):
        self.active, self.dataset, self.queries = active, dataset, []

    def execute(self, query, params=None):
        normalized = " ".join(query.split())
        self.queries.append((normalized, params))
        if "from public.datasets where id=" in normalized:
            return Result(self.dataset)
        if "count(*)::int count from public.execution_jobs" in normalized:
            return Result({"count": self.active})
        if normalized.startswith("insert into public.execution_jobs"):
            return Result({
                "id": uuid4(), "challenge_id": params[2], "round_id": params[3], "status": "queued",
                "language": "python", "runtime_identifier": params[5], "created_at": datetime.now(timezone.utc),
                "claimed_at": None, "started_at": None, "finished_at": None,
                "cancel_requested_at": None, "error_category": None,
            })
        if "from public.execution_job_datasets" in normalized:
            return Result(many=[])
        return Result({})


class Competition:
    def __init__(self, challenge=None, error=None):
        self.challenge, self.error = challenge, error

    def participant(self): return {"team_id": uuid4()}
    def _ensure_open_challenge(self, _challenge_id):
        if self.error: raise self.error
        return self.challenge


def repository(connection, competition, **settings):
    repo = ExecutionRepository(
        connection, AuthenticatedUser(uuid4(), "participant@example.com"),
        Settings(_env_file=None, app_env="test", **settings),
    )
    repo.competition = competition
    return repo


def payload(challenge_id, datasets=None, source="print(1)"):
    return ExecutionCreate(challenge_id=challenge_id, language="python", source_code=source, dataset_ids=datasets or [])


def test_locked_or_missing_challenge_is_rejected_before_queue_access():
    repo = repository(Connection(), Competition(error=HTTPException(403, "This challenge is locked.")))
    with pytest.raises(HTTPException) as caught:
        repo.create(payload(uuid4()))
    assert caught.value.status_code == 403
    assert not repo.connection.queries


def test_dataset_must_be_the_released_dataset_bound_to_the_challenge():
    challenge_id, allowed, other, round_id = uuid4(), uuid4(), uuid4(), uuid4()
    challenge = {"id": challenge_id, "round_id": round_id, "dataset_id": allowed}
    repo = repository(Connection(), Competition(challenge))
    with pytest.raises(HTTPException) as caught:
        repo.create(payload(challenge_id, [other]))
    assert caught.value.status_code == 404


def test_team_concurrency_limit_is_checked_under_an_advisory_lock():
    challenge_id = uuid4()
    repo = repository(Connection(active=1), Competition({"id": challenge_id, "round_id": uuid4(), "dataset_id": None}))
    with pytest.raises(HTTPException) as caught:
        repo.create(payload(challenge_id))
    assert caught.value.status_code == 429
    sql = " ".join(query for query, _ in repo.connection.queries)
    assert "pg_advisory_xact_lock" in sql


def test_valid_request_only_persists_server_derived_identity():
    challenge_id, round_id = uuid4(), uuid4()
    connection = Connection()
    repo = repository(connection, Competition({"id": challenge_id, "round_id": round_id, "dataset_id": None}))
    created = repo.create(payload(challenge_id))
    assert created["status"] == "queued"
    insert = next(params for query, params in connection.queries if query.startswith("insert into public.execution_jobs"))
    assert insert[2] == challenge_id and insert[3] == round_id


def test_configured_source_limit_is_enforced_before_database_access():
    challenge_id = uuid4()
    repo = repository(Connection(), Competition({"id": challenge_id, "round_id": uuid4(), "dataset_id": None}), execution_max_source_bytes=1024)
    with pytest.raises(HTTPException) as caught:
        repo.create(payload(challenge_id, source="x" * 1025))
    assert caught.value.status_code == 413
    assert not repo.connection.queries


def test_artifact_download_requires_team_owned_execution_and_artifact(monkeypatch):
    execution_id, artifact_id, team_id = uuid4(), uuid4(), uuid4()

    class ArtifactConnection:
        def execute(self, query, params=None):
            normalized = " ".join(query.split())
            if "from public.execution_jobs" in normalized:
                return Result({"id": execution_id} if params == (execution_id, team_id) else None)
            if "from public.execution_artifacts" in normalized:
                return Result({"filename": "summary.csv", "storage_path": "team/run/summary.csv"})
            return Result()

    repo = repository(ArtifactConnection(), Competition())
    repo._team_id = lambda: team_id
    monkeypatch.setattr("app.execution.repository.signed_artifact_download", lambda *_args: "https://signed.example/file")
    assert repo.artifact_download(execution_id, artifact_id) == {
        "url": "https://signed.example/file", "expires_in": 60, "filename": "summary.csv",
    }

    with pytest.raises(HTTPException) as caught:
        repo.artifact_download(uuid4(), artifact_id)
    assert caught.value.status_code == 404
