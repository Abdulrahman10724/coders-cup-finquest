from uuid import UUID, uuid4

import psycopg
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from app.core.config import Settings
from app.execution.sandbox import SandboxResult


CLAIM_LOCK_ID = 5066078348
RECOVERY_LOCK_ID = 5066078349


def worker_connection(settings: Settings) -> psycopg.Connection:
    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is required by the execution worker.")
    options = conninfo_to_dict(settings.database_url.get_secret_value())
    options.update(
        sslmode=options.get("sslmode", "require"), connect_timeout=15,
        application_name="finquest-execution-worker",
        options="-c statement_timeout=30000 -c lock_timeout=5000",
    )
    return psycopg.connect(**options, row_factory=dict_row, autocommit=True)


class LeaseLost(RuntimeError):
    pass


class WorkerRepository:
    def __init__(self, connection: psycopg.Connection, settings: Settings, worker_id: str):
        self.connection = connection
        self.settings = settings
        self.worker_id = worker_id

    def register(self, status: str, execution_id: UUID | None = None, diagnostic: str | None = None) -> None:
        self.connection.execute(
            """insert into private.execution_workers
               (worker_id,runtime_identifier,status,current_execution_id,diagnostic,last_seen_at)
               values(%s,%s,%s,%s,%s,now()) on conflict(worker_id) do update set
                 runtime_identifier=excluded.runtime_identifier,status=excluded.status,
                 current_execution_id=excluded.current_execution_id,diagnostic=excluded.diagnostic,last_seen_at=now()""",
            (self.worker_id, self.settings.execution_runtime_identifier, status, execution_id, diagnostic),
        )

    def claim(self) -> dict | None:
        with self.connection.transaction():
            self.connection.execute("select pg_advisory_xact_lock(%s)", (CLAIM_LOCK_ID,))
            active = self.connection.execute(
                """select count(*)::int count from public.execution_jobs
                   where status in ('preparing','running')"""
            ).fetchone()["count"]
            if active >= self.settings.execution_global_concurrency:
                return None
            candidate = self.connection.execute(
                """select id from public.execution_jobs
                   where status='queued' and cancel_requested_at is null and attempt_count=0
                   order by created_at,id for update skip locked limit 1"""
            ).fetchone()
            if not candidate:
                return None
            token = uuid4()
            row = self.connection.execute(
                """update public.execution_jobs set status='preparing',worker_id=%s,claim_token=%s,
                     attempt_count=attempt_count+1,claimed_at=now(),heartbeat_at=now(),
                     lease_expires_at=now()+(%s * interval '1 second') where id=%s returning *""",
                (self.worker_id, token, self.settings.execution_lease_seconds, candidate["id"]),
            ).fetchone()
            row["datasets"] = self.connection.execute(
                """select dataset_id,storage_path,alias,expected_sha256,expected_size_bytes
                   from public.execution_job_datasets where execution_id=%s order by alias""",
                (row["id"],),
            ).fetchall()
            self.register("busy", row["id"])
            return row

    def mark_running(self, job: dict) -> None:
        result = self.connection.execute(
            """update public.execution_jobs set status='running',started_at=now(),heartbeat_at=now(),
                 lease_expires_at=now()+(%s * interval '1 second')
               where id=%s and worker_id=%s and claim_token=%s and status='preparing'""",
            (self.settings.execution_lease_seconds, job["id"], self.worker_id, job["claim_token"]),
        )
        if result.rowcount != 1:
            raise LeaseLost("Execution claim was lost before sandbox startup.")

    def heartbeat(self, job: dict) -> None:
        result = self.connection.execute(
            """update public.execution_jobs set heartbeat_at=now(),
                 lease_expires_at=now()+(%s * interval '1 second')
               where id=%s and worker_id=%s and claim_token=%s and status in ('preparing','running')""",
            (self.settings.execution_lease_seconds, job["id"], self.worker_id, job["claim_token"]),
        )
        if result.rowcount != 1:
            raise LeaseLost("Execution lease was lost.")
        self.register("busy", job["id"])

    def cancel_requested(self, job: dict) -> bool:
        row = self.connection.execute(
            """select cancel_requested_at from public.execution_jobs
               where id=%s and worker_id=%s and claim_token=%s and status in ('preparing','running')""",
            (job["id"], self.worker_id, job["claim_token"]),
        ).fetchone()
        if not row:
            raise LeaseLost("Execution claim was lost while checking cancellation.")
        return row["cancel_requested_at"] is not None

    def finish(self, job: dict, result: SandboxResult, artifacts: list[dict] | None = None) -> None:
        artifacts = artifacts or []
        with self.connection.transaction():
            current = self.connection.execute(
                """select status from public.execution_jobs where id=%s and worker_id=%s and claim_token=%s
                   for update""", (job["id"], self.worker_id, job["claim_token"]),
            ).fetchone()
            if not current or current["status"] not in {"preparing", "running"}:
                raise LeaseLost("Execution claim was lost before result persistence.")
            self.connection.execute(
                """insert into public.execution_results
                   (execution_id,stdout,stderr,exit_code,duration_ms,runtime_identifier,output_truncated,resource_usage)
                   values(%s,%s,%s,%s,%s,%s,%s,%s)""",
                (job["id"], result.stdout, result.stderr, result.exit_code, result.duration_ms,
                 self.settings.execution_runtime_identifier, result.output_truncated, Jsonb(result.resource_usage)),
            )
            for artifact in artifacts:
                self.connection.execute(
                    """insert into public.execution_artifacts
                       (execution_id,team_id,filename,storage_path,media_type,size_bytes,sha256)
                       values(%s,%s,%s,%s,%s,%s,%s)""",
                    (job["id"], job["team_id"], artifact["filename"], artifact["storage_path"],
                     artifact["media_type"], artifact["size_bytes"], artifact["sha256"]),
                )
            update = self.connection.execute(
                """update public.execution_jobs set status=%s,error_category=%s,finished_at=now(),
                     heartbeat_at=now(),lease_expires_at=null where id=%s and worker_id=%s and claim_token=%s""",
                (result.status, result.error_category, job["id"], self.worker_id, job["claim_token"]),
            )
            if update.rowcount != 1:
                raise LeaseLost("Execution claim was lost during result persistence.")
            self.register("ready")

    def acquire_recovery_lock(self) -> bool:
        return self.connection.execute(
            "select pg_try_advisory_lock(%s) acquired", (RECOVERY_LOCK_ID,),
        ).fetchone()["acquired"]

    def release_recovery_lock(self) -> None:
        self.connection.execute("select pg_advisory_unlock(%s)", (RECOVERY_LOCK_ID,))

    def stale_jobs(self) -> list[dict]:
        return self.connection.execute(
            """select * from public.execution_jobs where status in ('preparing','running')
               and lease_expires_at<now() order by lease_expires_at,id"""
        ).fetchall()

    def mark_interrupted(self, job: dict) -> bool:
        result = SandboxResult(
            status="infrastructure_error", error_category="worker_interrupted", stdout="",
            stderr="The execution worker stopped before the job completed.", exit_code=None,
            duration_ms=0, output_truncated=False, resource_usage={},
        )
        with self.connection.transaction():
            current = self.connection.execute(
                """select status,lease_expires_at from public.execution_jobs
                   where id=%s for update skip locked""", (job["id"],),
            ).fetchone()
            if not current or current["status"] not in {"preparing", "running"}:
                return False
            expired = self.connection.execute("select %s<now() expired", (current["lease_expires_at"],)).fetchone()["expired"]
            if not expired:
                return False
            self.connection.execute(
                """insert into public.execution_results
                   (execution_id,stdout,stderr,exit_code,duration_ms,runtime_identifier,output_truncated,resource_usage)
                   values(%s,%s,%s,%s,%s,%s,%s,%s)""",
                (job["id"], result.stdout, result.stderr, result.exit_code, result.duration_ms,
                 self.settings.execution_runtime_identifier, False, Jsonb({})),
            )
            self.connection.execute(
                """update public.execution_jobs set status='infrastructure_error',
                     error_category='worker_interrupted',finished_at=now(),lease_expires_at=null
                   where id=%s""", (job["id"],),
            )
            return True
