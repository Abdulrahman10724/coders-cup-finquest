import asyncio
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
import threading
import time
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status

from app.core.config import Settings, get_settings
from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.execution.repository import ExecutionRepository
from app.execution.schemas import (
    ArtifactDownload, ExecutionCreate, ExecutionHistory, ExecutionReadiness, ExecutionRecord, ExecutionResult,
    WorkbenchRunRequest, WorkbenchRunResponse,
)
from app.execution.workbench import execute_workbench_code
from app.repositories.competition import is_round1_closed_cached
from app.services.round_access import RoundAccessService, round_access_dependency

router = APIRouter(prefix="/executions", tags=["executions"])
# Code runs are a Round 1 activity only.
round_one_access = round_access_dependency(1)

_WORKBENCH_EXECUTOR = ThreadPoolExecutor(max_workers=64, thread_name_prefix="finquest-wb")
_rate_lock = threading.Lock()
_user_run_timestamps: dict[UUID, deque[float]] = defaultdict(deque)
_user_inflight_counts: dict[UUID, int] = defaultdict(int)
_MAX_CONCURRENT_RUNS_PER_USER = 2


def _require_round_one(provider, user: AuthenticatedUser, settings: Settings) -> None:
    """Round-order check on a short-lived connection, released before any code runs."""
    opened = provider(settings) if provider is get_database else provider()
    if hasattr(opened, "__next__"):
        try:
            RoundAccessService(next(opened), user, settings).require(1)
        finally:
            opened.close()
    else:
        RoundAccessService(opened, user, settings).require(1)


def _check_workbench_limits(user_id: UUID, settings: Settings) -> None:
    if is_round1_closed_cached():
        raise HTTPException(409, "The submission deadline has passed.")
    now = time.monotonic()
    limit_per_min = getattr(settings, "workbench_rate_limit_per_minute", 30)
    with _rate_lock:
        if _user_inflight_counts.get(user_id, 0) >= _MAX_CONCURRENT_RUNS_PER_USER:
            raise HTTPException(429, "A script is already running for your session. Please wait for it to finish.")
        history = _user_run_timestamps[user_id]
        while history and history[0] <= now - 60.0:
            history.popleft()
        if len(history) >= limit_per_min:
            raise HTTPException(429, "Too many code executions in a short period. Please wait a few seconds.")
        history.append(now)
        _user_inflight_counts[user_id] = _user_inflight_counts.get(user_id, 0) + 1
        if len(_user_run_timestamps) > 5000:
            for uid in list(_user_run_timestamps):
                if not _user_run_timestamps[uid] or _user_run_timestamps[uid][-1] <= now - 60.0:
                    _user_run_timestamps.pop(uid, None)


def _release_workbench_inflight(user_id: UUID) -> None:
    with _rate_lock:
        remaining = _user_inflight_counts.get(user_id, 0) - 1
        if remaining > 0:
            _user_inflight_counts[user_id] = remaining
        else:
            _user_inflight_counts.pop(user_id, None)


def execution_repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    settings: Settings = Depends(get_settings),
) -> ExecutionRepository:
    return ExecutionRepository(connection, user, settings)


@router.post("", response_model=ExecutionRecord, status_code=status.HTTP_202_ACCEPTED)
def create_execution(
    payload: ExecutionCreate, repo: ExecutionRepository = Depends(execution_repository),
    _access=Depends(round_one_access),
):
    """Validate authority and enqueue Python; no participant code runs in FastAPI."""
    return repo.create(payload)


@router.post("/workbench-run", response_model=WorkbenchRunResponse)
async def run_workbench_execution(
    request: Request,
    payload: WorkbenchRunRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
):
    """Execute Round 1 Python Workbench script in isolated sandbox without holding a DB connection."""
    override = request.app.dependency_overrides.get(execution_repository)
    if override is not None:
        repo = override()
        return repo.workbench_run(payload.source_code, payload.challenge_id)

    source_bytes = len(payload.source_code.encode("utf-8"))
    if source_bytes > settings.execution_max_source_bytes:
        raise HTTPException(413, f"Python source exceeds the {settings.execution_max_source_bytes}-byte limit.")

    provider = request.app.dependency_overrides.get(get_database, get_database)
    await asyncio.to_thread(_require_round_one, provider, user, settings)
    _check_workbench_limits(user.id, settings)
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            _WORKBENCH_EXECUTOR,
            execute_workbench_code,
            settings,
            payload.source_code,
            None,
        )
    finally:
        _release_workbench_inflight(user.id)


@router.get("", response_model=ExecutionHistory)
def execution_history(
    challenge_id: UUID | None = None,
    limit: int = Query(20, ge=1, le=50), offset: int = Query(0, ge=0),
    repo: ExecutionRepository = Depends(execution_repository),
):
    return repo.history(challenge_id=challenge_id, limit=limit, offset=offset)


@router.get("/readiness", response_model=ExecutionReadiness)
def execution_readiness(repo: ExecutionRepository = Depends(execution_repository)):
    """Worker/sandbox readiness, separate from FastAPI process liveness."""
    return repo.readiness()


@router.get("/{execution_id}", response_model=ExecutionRecord)
def execution_status(execution_id: UUID, repo: ExecutionRepository = Depends(execution_repository)):
    return repo.get(execution_id)


@router.get("/{execution_id}/result", response_model=ExecutionResult)
def execution_result(execution_id: UUID, repo: ExecutionRepository = Depends(execution_repository)):
    return repo.result(execution_id)


@router.post("/{execution_id}/cancel", response_model=ExecutionRecord)
def cancel_execution(execution_id: UUID, repo: ExecutionRepository = Depends(execution_repository)):
    return repo.cancel(execution_id)


@router.post(
    "/{execution_id}/artifacts/{artifact_id}/download-url",
    response_model=ArtifactDownload,
)
def artifact_download(
    execution_id: UUID, artifact_id: UUID,
    repo: ExecutionRepository = Depends(execution_repository),
):
    return repo.artifact_download(execution_id, artifact_id)
