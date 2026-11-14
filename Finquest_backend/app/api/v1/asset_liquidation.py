from fastapi import APIRouter, Depends
import psycopg

from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.asset_liquidation import PostgresLiquidationStore
from app.round3.asset_liquidation import LiquidationService
from app.schemas.asset_liquidation import IgnoredPriceRequest, SellAssetRequest
from app.services.round_access import round_access_dependency

router = APIRouter(
    prefix="/round-3",
    tags=["round-3-asset-liquidation"],
)
round_three_access = round_access_dependency(3)


def get_liquidation_service(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    _access=Depends(round_three_access),
) -> LiquidationService:
    return LiquidationService(PostgresLiquidationStore(connection, user))


@router.get("/assets")
def list_assets(service: LiquidationService = Depends(get_liquidation_service)):
    return service.list_assets()


@router.get("/assets/evaluation")
def evaluation(service: LiquidationService = Depends(get_liquidation_service)):
    return service.evaluation()


@router.post("/assets/complete")
def complete(service: LiquidationService = Depends(get_liquidation_service)):
    return service.complete()


@router.get("/assets/{asset_id}")
def asset_detail(asset_id: str, service: LiquidationService = Depends(get_liquidation_service)):
    return service.asset_detail(asset_id)


@router.post("/assets/{asset_id}/investigate")
def investigate(asset_id: str, service: LiquidationService = Depends(get_liquidation_service)):
    return service.investigate(asset_id)


@router.post("/assets/{asset_id}/sale-preview")
def sale_preview(
    asset_id: str,
    payload: IgnoredPriceRequest | None = None,
    service: LiquidationService = Depends(get_liquidation_service),
):
    if payload is not None:
        _discarded_client_prices = (payload.offered_price, payload.book_value)
        del _discarded_client_prices
    return service.preview(asset_id)


@router.post("/assets/{asset_id}/sell")
def sell(
    asset_id: str,
    payload: SellAssetRequest,
    service: LiquidationService = Depends(get_liquidation_service),
):
    _discarded_client_prices = (payload.offered_price, payload.book_value)
    del _discarded_client_prices
    return service.sell(asset_id, payload.idempotency_key)


@router.get("/liquidity")
def liquidity(service: LiquidationService = Depends(get_liquidation_service)):
    return service.liquidity()
