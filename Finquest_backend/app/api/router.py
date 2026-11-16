from fastapi import APIRouter
from app.api.v1.competition import router as competition_router
from app.api.v1.executions import router as execution_router
from app.api.v1.finance import router as finance_router
from app.api.v1.treasury import router as treasury_router
from app.api.v1.round3 import router as round3_router
from app.api.v1.asset_liquidation import router as asset_liquidation_router
from app.api.v1.borrower_negotiation import admin_router as borrower_admin_router
from app.api.v1.borrower_negotiation import router as borrower_negotiation_router
from app.api.v1.round3_episodes import router as round3_episode_router
from app.api.v1.round3_scoring import admin_router as round3_scoring_admin_router
from app.api.v1.round3_scoring import router as round3_scoring_router
from app.api.v1.admin import router as admin_router
from app.api.v1.auth import router as auth_router
from app.schemas.common import HealthResponse

router = APIRouter(prefix="/api/v1")


@router.get("/health", response_model=HealthResponse, tags=["health"])
def health() -> HealthResponse:
    """Process liveness only; does not assert database or sandbox readiness."""
    return HealthResponse()


router.include_router(competition_router)
router.include_router(execution_router)
router.include_router(finance_router)
router.include_router(treasury_router)
router.include_router(round3_router)
router.include_router(asset_liquidation_router)
router.include_router(borrower_negotiation_router)
router.include_router(round3_episode_router)
router.include_router(borrower_admin_router)
router.include_router(round3_scoring_router)
router.include_router(round3_scoring_admin_router)
router.include_router(admin_router)
router.include_router(auth_router)
