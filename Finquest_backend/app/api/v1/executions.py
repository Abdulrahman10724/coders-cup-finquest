from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, Query, status

from app.core.config import Settings, get_settings
from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.execution.repository import ExecutionRepository
from app.execution.schemas import (
    ArtifactDownload, ExecutionCreate, ExecutionHistory, ExecutionReadiness, ExecutionRecord, ExecutionResult,
    WorkbenchRunRequest, WorkbenchRunResponse,
)

router = APIRouter(prefix="/executions", tags=["executions"])


def execution_repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    settings: Settings = Depends(get_settings),
) -> ExecutionRepository:
    return ExecutionRepository(connection, user, settings)


@router.post("", response_model=ExecutionRecord, status_code=status.HTTP_202_ACCEPTED)
def create_execution(payload: ExecutionCreate, repo: ExecutionRepository = Depends(execution_repository)):
    """Validate authority and enqueue Python; no participant code runs in FastAPI."""
    return repo.create(payload)


@router.post("/workbench-run", response_model=WorkbenchRunResponse)
def run_workbench_execution(
    payload: WorkbenchRunRequest,
    repo: ExecutionRepository = Depends(execution_repository),
):
    """Execute Round 1 Python Workbench script inside isolated sandbox and return stdout + CSV exports."""
    return repo.workbench_run(payload.source_code, payload.challenge_id)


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
