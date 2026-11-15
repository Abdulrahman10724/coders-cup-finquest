"""Run the independent FinQuest execution worker."""
import argparse
from dataclasses import replace
from datetime import datetime, timezone
import json
import logging
import os
from pathlib import Path
import shutil
import socket
import time

from app.core.config import Settings
from app.execution.artifacts import (
    ArtifactPolicyError, collect_and_upload_artifacts, remove_uploaded_artifacts,
)
from app.execution.datasets import DatasetPreparationError, stage_dataset
from app.execution.sandbox import DockerSandbox, SandboxCleanupPending, SandboxResult, SandboxUnavailable
from app.execution.workbench import LocalPythonSandbox, prepare_execution_workspace
from app.execution.worker_repository import LeaseLost, WorkerRepository, worker_connection


logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("finquest.execution.worker")


def log(event: str, **fields) -> None:
    logger.info(json.dumps({"event": event, **fields}, default=str, separators=(",", ":")))


def failure(category: str, message: str, *, status: str = "infrastructure_error") -> SandboxResult:
    return SandboxResult(
        status=status, error_category=category, stdout="", stderr=message, exit_code=None,
        duration_ms=0, output_truncated=False, resource_usage={},
    )


class ExecutionWorker:
    def __init__(self, settings: Settings, worker_id: str):
        self.settings = settings
        self.worker_id = worker_id
        self.connection = worker_connection(settings)
        self.repository = WorkerRepository(self.connection, settings, worker_id)
        self.sandbox = DockerSandbox(settings)
        self.root = settings.sandbox_staging_root.resolve()

    def recover_interrupted(self) -> None:
        if not self.repository.acquire_recovery_lock():
            return
        try:
            for job in self.repository.stale_jobs():
                execution_id = str(job["id"])
                if self.sandbox.container_exists(execution_id) and not self.sandbox.remove_container(execution_id):
                    log("recovery_cleanup_failed", execution_id=execution_id)
                    continue
                if self.repository.mark_interrupted(job):
                    shutil.rmtree(self.root / execution_id, ignore_errors=True)
                    log("execution_interrupted", execution_id=execution_id, team_id=job["team_id"])
        finally:
            self.repository.release_recovery_lock()

    def process(self, job: dict) -> bool:
        execution_id = str(job["id"])
        staging = self.root / execution_id
        staging.mkdir(parents=True, exist_ok=True, mode=0o755)
        staging.chmod(0o755)
        code_dir, datasets_dir, outputs_dir = staging / "code", staging / "datasets", staging / "outputs"
        artifacts: list[dict] = []
        preserve_staging = False
        try:
            worker_started = time.monotonic()
            queue_wait_ms = max(0, round((datetime.now(timezone.utc) - job["created_at"]).total_seconds() * 1000))
            log("execution_claimed", execution_id=execution_id, team_id=job["team_id"],
                challenge_id=job["challenge_id"], queue_wait_ms=queue_wait_ms)
            if job["runtime_identifier"] != self.settings.execution_runtime_identifier:
                self.repository.finish(job, failure("sandbox_unavailable", "The requested pinned runtime is unavailable."))
                return True
            for directory in (code_dir, datasets_dir, outputs_dir):
                directory.mkdir(parents=True, exist_ok=True, mode=0o755)
                directory.chmod(0o755)
            outputs_dir.chmod(0o777)
            dataset_stage_started = time.monotonic()
            for dataset in job["datasets"]:
                stage_dataset(
                    self.settings, dataset, datasets_dir,
                    progress=lambda: self.repository.heartbeat(job),
                )
            dataset_stage_ms = round((time.monotonic() - dataset_stage_started) * 1000)
            prepare_execution_workspace(
                code_dir, datasets_dir, outputs_dir, job["source_code"], include_default_r1_ledger=True
            )
            if self.repository.cancel_requested(job):
                self.repository.finish(job, failure("cancelled", "Execution was cancelled.", status="cancelled"))
                log("execution_cancelled", execution_id=execution_id, team_id=job["team_id"])
                return True
            self.repository.mark_running(job)
            sandbox_started = time.monotonic()
            log("execution_started", execution_id=execution_id, team_id=job["team_id"], challenge_id=job["challenge_id"])
            if self.settings.sandbox_engine == "local":
                result = LocalPythonSandbox(self.settings).run(
                    execution_id, code_dir, datasets_dir, outputs_dir,
                    cancel_requested=lambda: self.repository.cancel_requested(job),
                    heartbeat=lambda: self.repository.heartbeat(job),
                )
            else:
                try:
                    result = self.sandbox.run(
                        execution_id, code_dir, datasets_dir, outputs_dir,
                        cancel_requested=lambda: self.repository.cancel_requested(job),
                        heartbeat=lambda: self.repository.heartbeat(job),
                    )
                except SandboxUnavailable:
                    if self.settings.sandbox_engine == "auto":
                        result = LocalPythonSandbox(self.settings).run(
                            execution_id, code_dir, datasets_dir, outputs_dir,
                            cancel_requested=lambda: self.repository.cancel_requested(job),
                            heartbeat=lambda: self.repository.heartbeat(job),
                        )
                    else:
                        raise
            sandbox_ms = round((time.monotonic() - sandbox_started) * 1000)
            result = replace(result, resource_usage={
                **result.resource_usage,
                "timing_ms": {
                    "queue_wait": queue_wait_ms,
                    "worker_preparation": round((sandbox_started - worker_started) * 1000),
                    "dataset_staging": dataset_stage_ms,
                    "sandbox_lifecycle": sandbox_ms,
                    "worker_total": round((time.monotonic() - worker_started) * 1000),
                },
            })
            if result.status == "succeeded":
                artifact_started = time.monotonic()
                try:
                    artifacts = collect_and_upload_artifacts(
                        self.settings, execution_id=job["id"], team_id=job["team_id"], output_dir=outputs_dir,
                    )
                except ArtifactPolicyError as exc:
                    result = SandboxResult(
                        status="failed", error_category="runtime_error", stdout=result.stdout,
                        stderr=(result.stderr + "\n" + str(exc)).strip(), exit_code=result.exit_code,
                        duration_ms=result.duration_ms, output_truncated=result.output_truncated,
                        resource_usage=result.resource_usage,
                    )
                result = replace(result, resource_usage={
                    **result.resource_usage,
                    "timing_ms": {
                        **result.resource_usage.get("timing_ms", {}),
                        "artifact_collection": round((time.monotonic() - artifact_started) * 1000),
                    },
                })
            self.repository.finish(job, result, artifacts)
            log("execution_finished", execution_id=execution_id, team_id=job["team_id"],
                challenge_id=job["challenge_id"], status=result.status, duration_ms=result.duration_ms,
                timing_ms=result.resource_usage.get("timing_ms", {}), output_truncated=result.output_truncated)
            if result.status == "infrastructure_error":
                detail = result.infrastructure_diagnostic or "docker_process_failure"
                log("execution_sandbox_error", execution_id=execution_id, detail=detail)
            return True
        except DatasetPreparationError:
            self.repository.finish(job, failure("dataset_preparation", "The authorized dataset could not be prepared."))
            log("dataset_preparation_failed", execution_id=execution_id, team_id=job["team_id"])
            return True
        except SandboxUnavailable as exc:
            if artifacts:
                remove_uploaded_artifacts(self.settings, artifacts)
            try:
                self.repository.finish(job, failure("sandbox_unavailable", "The isolated execution service is unavailable."))
            except LeaseLost:
                pass
            diagnostic = str(exc)
            self.repository.register("unavailable", diagnostic=diagnostic)
            log("sandbox_unavailable", execution_id=execution_id, team_id=job["team_id"], diagnostic=diagnostic)
            return False
        except LeaseLost:
            if artifacts:
                remove_uploaded_artifacts(self.settings, artifacts)
            log("execution_lease_lost", execution_id=execution_id, team_id=job["team_id"])
            return True
        except SandboxCleanupPending:
            preserve_staging = True
            log("sandbox_cleanup_pending", execution_id=execution_id, team_id=job["team_id"])
            raise
        except Exception as exc:
            if artifacts:
                remove_uploaded_artifacts(self.settings, artifacts)
            try:
                self.repository.finish(job, failure("persistence_error", "The execution worker could not persist the result."))
            except Exception:
                pass
            log("execution_infrastructure_error", execution_id=execution_id, team_id=job["team_id"], error_type=type(exc).__name__)
            try:
                self.repository.register("unavailable", diagnostic="Worker persistence failed.")
            except Exception:
                pass
            return False
        finally:
            if not preserve_staging:
                shutil.rmtree(staging, ignore_errors=True)

    def run(self, *, once: bool = False) -> int:
        self.root.mkdir(parents=True, exist_ok=True, mode=0o755)
        self.root.chmod(0o755)
        try:
            if self.settings.sandbox_engine != "local":
                self.sandbox.assert_available()
        except SandboxUnavailable as exc:
            if self.settings.sandbox_engine == "auto":
                log("worker_docker_fallback_local", worker_id=self.worker_id, diagnostic=str(exc))
            else:
                self.repository.register("unavailable", diagnostic=str(exc))
                log("worker_unavailable", worker_id=self.worker_id, diagnostic=str(exc))
                return 1
        self.recover_interrupted()
        self.repository.register("ready")
        log("worker_ready", worker_id=self.worker_id, runtime=self.settings.execution_runtime_identifier)
        try:
            while True:
                job = self.repository.claim()
                if job:
                    if not self.process(job):
                        return 1
                else:
                    self.repository.register("ready")
                    if once:
                        return 0
                    time.sleep(self.settings.execution_poll_seconds)
                if once:
                    return 0
        except KeyboardInterrupt:
            self.repository.register("stopping")
            return 0
        finally:
            self.connection.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true", help="Process at most one job and exit")
    parser.add_argument("--worker-id", default=f"{socket.gethostname()}-{os.getpid()}")
    args = parser.parse_args()
    return ExecutionWorker(Settings(), args.worker_id).run(once=args.once)


if __name__ == "__main__":
    raise SystemExit(main())
