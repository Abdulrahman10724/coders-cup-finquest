from pathlib import Path
from uuid import UUID

import psycopg
from fastapi import HTTPException
from psycopg.errors import UniqueViolation

from app.core.config import Settings
from app.core.security import AuthenticatedUser
from app.execution.schemas import ExecutionCreate, TERMINAL_STATUSES
from app.execution.artifacts import signed_artifact_download
from app.execution.workbench import execute_workbench_code
from app.repositories.competition import CompetitionRepository


ACTIVE_STATUSES = ("queued", "preparing", "running")


class ExecutionRepository:
    """Participant-scoped execution persistence; every read is team-filtered."""

    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser, settings: Settings):
        self.connection = connection
        self.user = user
        self.settings = settings
        self.competition = CompetitionRepository(connection, user)

    def _team_id(self) -> UUID:
        return self.competition.participant()["team_id"]

    def _datasets(self, execution_id: UUID) -> list[dict]:
        rows = self.connection.execute(
            """select dataset_id id,alias from public.execution_job_datasets
               where execution_id=%s order by alias""", (execution_id,),
        ).fetchall()
        return [{**row, "path": f"/datasets/{row['alias']}"} for row in rows]

    def _datasets_batch(self, execution_ids: list[UUID]) -> dict[UUID, list[dict]]:
        if not execution_ids:
            return {}
        rows = self.connection.execute(
            """select execution_id, dataset_id id, alias from public.execution_job_datasets
               where execution_id = any(%s) order by execution_id, alias""",
            (execution_ids,),
        ).fetchall()
        grouped: dict[UUID, list[dict]] = {eid: [] for eid in execution_ids}
        for row in rows:
            grouped.setdefault(row["execution_id"], []).append({
                "id": row["id"],
                "alias": row["alias"],
                "path": f"/datasets/{row['alias']}",
            })
        return grouped

    def _record(self, row: dict, datasets: list[dict] | None = None) -> dict:
        return {
            "execution_id": row["id"], "challenge_id": row["challenge_id"],
            "round_id": row["round_id"], "status": row["status"], "runtime": row["language"],
            "runtime_identifier": row["runtime_identifier"], "created_at": row["created_at"],
            "claimed_at": row["claimed_at"], "started_at": row["started_at"],
            "finished_at": row["finished_at"],
            "cancel_requested": row["cancel_requested_at"] is not None,
            "error_category": row["error_category"],
            "datasets": datasets if datasets is not None else self._datasets(row["id"]),
        }

    def create(self, payload: ExecutionCreate) -> dict:
        source_bytes = len(payload.source_code.encode("utf-8"))
        if source_bytes > self.settings.execution_max_source_bytes:
            raise HTTPException(413, f"Python source exceeds the {self.settings.execution_max_source_bytes}-byte limit.")

        challenge = self.competition._ensure_open_challenge(payload.challenge_id)
        team_id = self._team_id()
        requested = payload.dataset_ids
        allowed = {challenge["dataset_id"]} if challenge.get("dataset_id") else set()
        if any(dataset_id not in allowed for dataset_id in requested):
            raise HTTPException(404, "A requested dataset is not authorized for this challenge.")

        datasets: list[dict] = []
        for index, dataset_id in enumerate(requested, start=1):
            dataset = self.connection.execute(
                """select id,storage_path,original_filename,media_type,size_bytes,sha256
                   from public.datasets where id=%s and round_id=%s and visibility='released'""",
                (dataset_id, challenge["round_id"]),
            ).fetchone()
            if not dataset:
                raise HTTPException(404, "A requested dataset is not authorized for this challenge.")
            suffix = Path(dataset["original_filename"]).suffix.lower()
            if not suffix:
                suffix = {"text/csv": ".csv", "application/json": ".json",
                          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx"}.get(dataset["media_type"], "")
            if suffix not in {".csv", ".json", ".xlsx"}:
                raise HTTPException(415, "This dataset format is not supported by the execution runtime.")
            dataset["alias"] = f"dataset_{index}{suffix}"
            datasets.append(dataset)

        self.connection.execute(
            "select pg_advisory_xact_lock(hashtextextended(%s,0))", (f"execution:{team_id}",),
        )
        active = self.connection.execute(
            "select count(*)::int count from public.execution_jobs where team_id=%s and status=any(%s)",
            (team_id, list(ACTIVE_STATUSES)),
        ).fetchone()["count"]
        if active >= self.settings.execution_concurrent_jobs_per_team:
            raise HTTPException(429, "This team already has an active execution job.")

        try:
            job = self.connection.execute(
                """insert into public.execution_jobs
                   (team_id,user_id,challenge_id,round_id,language,source_code,runtime_identifier)
                   values(%s,%s,%s,%s,'python',%s,%s) returning *""",
                (team_id, self.user.id, challenge["id"], challenge["round_id"],
                 payload.source_code, self.settings.execution_runtime_identifier),
            ).fetchone()
            for dataset in datasets:
                self.connection.execute(
                    """insert into public.execution_job_datasets
                       (execution_id,dataset_id,storage_path,alias,expected_sha256,expected_size_bytes)
                       values(%s,%s,%s,%s,%s,%s)""",
                    (job["id"], dataset["id"], dataset["storage_path"], dataset["alias"],
                     dataset["sha256"], dataset["size_bytes"]),
                )
        except UniqueViolation as exc:
            raise HTTPException(429, "This team already has an active execution job.") from exc
        return self._record(job)

    def get(self, execution_id: UUID) -> dict:
        row = self.connection.execute(
            "select * from public.execution_jobs where id=%s and team_id=%s",
            (execution_id, self._team_id()),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Execution job not found.")
        return self._record(row)

    def history(self, *, challenge_id: UUID | None, limit: int, offset: int) -> dict:
        team_id = self._team_id()
        where = "team_id=%s"
        params: list = [team_id]
        if challenge_id:
            where += " and challenge_id=%s"
            params.append(challenge_id)
        total = self.connection.execute(
            f"select count(*)::int count from public.execution_jobs where {where}", params,
        ).fetchone()["count"]
        rows = self.connection.execute(
            f"""select * from public.execution_jobs where {where}
                order by created_at desc,id desc limit %s offset %s""",
            [*params, limit, offset],
        ).fetchall()
        datasets_map = self._datasets_batch([row["id"] for row in rows])
        return {
            "items": [self._record(row, datasets_map.get(row["id"], [])) for row in rows],
            "limit": limit,
            "offset": offset,
            "total": total,
        }

    def result(self, execution_id: UUID) -> dict:
        status = self.get(execution_id)
        if status["status"] not in {item.value for item in TERMINAL_STATUSES}:
            raise HTTPException(409, "Execution result is not available while the job is active.")
        result = self.connection.execute(
            "select * from public.execution_results where execution_id=%s", (execution_id,),
        ).fetchone()
        if not result:
            raise HTTPException(503, "The terminal execution result is unavailable.")
        artifacts = self.connection.execute(
            """select id,filename,media_type,size_bytes,sha256 from public.execution_artifacts
               where execution_id=%s order by filename""", (execution_id,),
        ).fetchall()
        return {
            "execution_id": execution_id, "status": status["status"],
            "stdout": result["stdout"], "stderr": result["stderr"],
            "exit_code": result["exit_code"], "duration_ms": result["duration_ms"],
            "runtime_identifier": result["runtime_identifier"],
            "output_truncated": result["output_truncated"],
            "resource_usage": result["resource_usage"],
            "error_category": status["error_category"], "artifacts": artifacts,
        }

    def cancel(self, execution_id: UUID) -> dict:
        team_id = self._team_id()
        row = self.connection.execute(
            "select * from public.execution_jobs where id=%s and team_id=%s for update",
            (execution_id, team_id),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Execution job not found.")
        if row["status"] == "queued":
            row = self.connection.execute(
                """update public.execution_jobs set status='cancelled',cancel_requested_at=now(),
                     finished_at=now(),error_category='cancelled' where id=%s returning *""",
                (execution_id,),
            ).fetchone()
            self.connection.execute(
                """insert into public.execution_results
                   (execution_id,duration_ms,runtime_identifier,resource_usage)
                   values(%s,0,%s,'{}')""", (execution_id, row["runtime_identifier"]),
            )
        elif row["status"] in {"preparing", "running"} and row["cancel_requested_at"] is None:
            row = self.connection.execute(
                "update public.execution_jobs set cancel_requested_at=now() where id=%s returning *",
                (execution_id,),
            ).fetchone()
        return self._record(row)

    def artifact_download(self, execution_id: UUID, artifact_id: UUID) -> dict:
        team_id = self._team_id()
        job = self.connection.execute(
            "select id from public.execution_jobs where id=%s and team_id=%s",
            (execution_id, team_id),
        ).fetchone()
        if not job:
            raise HTTPException(404, "Execution job not found.")
        artifact = self.connection.execute(
            """select filename,storage_path from public.execution_artifacts
               where id=%s and execution_id=%s and team_id=%s""",
            (artifact_id, execution_id, team_id),
        ).fetchone()
        if not artifact:
            raise HTTPException(404, "Execution artifact not found.")
        try:
            url = signed_artifact_download(self.settings, artifact["storage_path"])
        except RuntimeError as exc:
            raise HTTPException(502, "A secure artifact download link could not be created.") from exc
        return {"url": url, "expires_in": 60, "filename": artifact["filename"]}

    def readiness(self) -> dict:
        row = self.connection.execute(
            """select count(*) filter(where status='ready' and last_seen_at>now()-interval '20 seconds')::int ready,
                      max(last_seen_at) last_seen
               from private.execution_workers"""
        ).fetchone()
        return {
            "available": row["ready"] > 0 or self.settings.sandbox_engine in {"local", "auto"},
            "runtime_identifier": self.settings.execution_runtime_identifier,
            "ready_workers": row["ready"], "last_heartbeat_at": row["last_seen"],
        }

    def workbench_run(self, source_code: str, challenge_id: UUID | None = None) -> dict:
        source_bytes = len(source_code.encode("utf-8"))
        if source_bytes > self.settings.execution_max_source_bytes:
            raise HTTPException(413, f"Python source exceeds the {self.settings.execution_max_source_bytes}-byte limit.")
        self._team_id()
        if challenge_id is not None:
            row = self.connection.execute(
                "select id from public.challenges where id=%s", (challenge_id,)
            ).fetchone()
            if row:
                self.competition._ensure_open_challenge(challenge_id)
        return execute_workbench_code(self.settings, source_code)
