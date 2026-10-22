from fastapi import APIRouter
from app.schemas.common import HealthResponse

router = APIRouter(prefix="/api/v1")


@router.get("/health", response_model=HealthResponse, tags=["health"])
def health() -> HealthResponse:
    """Process liveness only; does not assert database or sandbox readiness."""
    return HealthResponse()
