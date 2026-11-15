from contextlib import nullcontext
from datetime import datetime, timezone
from uuid import uuid4

from app.core.config import Settings
from app.execution.worker_repository import WorkerRepository


class Result:
    def __init__(self, one=None, many=None, rowcount=1):
        self.one, self.many, self.rowcount = one, many or [], rowcount
    def fetchone(self): return self.one
    def fetchall(self): return self.many


class SharedQueueConnection:
    def __init__(self):
        self.available = True
        self.queries = []
        self.job_id = uuid4()

    def transaction(self): return nullcontext()

    def execute(self, query, params=None):
        normalized = " ".join(query.split())
        self.queries.append(normalized)
        if "select id from public.execution_jobs" in normalized:
            return Result({"id": self.job_id} if self.available else None)
        if "count(*)::int count from public.execution_jobs" in normalized:
            return Result({"count": 0})
        if normalized.startswith("update public.execution_jobs set status='preparing'"):
            self.available = False
            return Result({
                "id": self.job_id, "team_id": uuid4(), "challenge_id": uuid4(),
                "claim_token": params[1], "source_code": "print(1)", "datasets": [],
            })
        if "from public.execution_job_datasets" in normalized:
            return Result(many=[])
        return Result({"acquired": True})


def test_two_workers_cannot_claim_the_same_queue_row():
    connection = SharedQueueConnection()
    settings = Settings(_env_file=None, app_env="test")
    first = WorkerRepository(connection, settings, "worker-a").claim()
    second = WorkerRepository(connection, settings, "worker-b").claim()
    assert first["id"] == connection.job_id
    assert second is None
    assert any("for update skip locked" in query for query in connection.queries)
    assert any("pg_advisory_xact_lock" in query for query in connection.queries)
