import psycopg
from uuid import UUID
from fastapi import APIRouter, Depends
from app.core.database import get_database
from app.core.security import AuthenticatedUser,get_current_user
from app.repositories.round3 import Round3Repository
from app.schemas.round3 import CrisisCommit,CrisisPreview,CrisisReceiptResponse,CrisisStateResponse,CrisisTransition
from app.services.round_access import round_access_dependency
router=APIRouter(prefix="/round-3",tags=["round-3-crisis"])
round_three_access=round_access_dependency(3)
def repository(user: AuthenticatedUser=Depends(get_current_user),connection: psycopg.Connection=Depends(get_database),_access=Depends(round_three_access)): return Round3Repository(connection,user)
@router.get("/scenario")
def scenario(repo:Round3Repository=Depends(repository)): return repo.released_scenario()
@router.post("/sessions/{scenario_id}/initialize",response_model=CrisisStateResponse)
def initialize(scenario_id: UUID,repo:Round3Repository=Depends(repository)): return repo.initialize(scenario_id)
@router.get("/sessions/{scenario_id}/state",response_model=CrisisStateResponse)
def state(scenario_id: UUID,repo:Round3Repository=Depends(repository)): return repo.state(scenario_id)
@router.post("/actions/preview")
def preview(payload:CrisisPreview,repo:Round3Repository=Depends(repository)): return repo.preview(payload)
@router.post("/actions/commit",response_model=CrisisReceiptResponse)
def commit(payload:CrisisCommit,repo:Round3Repository=Depends(repository)): return repo.commit(payload)
@router.get("/sessions/{scenario_id}/history")
def history(scenario_id: UUID,repo:Round3Repository=Depends(repository)): return repo.history(scenario_id)
@router.get("/sessions/{scenario_id}/stations/{station_id}")
def station(scenario_id:UUID,station_id:str,repo:Round3Repository=Depends(repository)): return repo.station(scenario_id,station_id)
@router.post("/turns/advance",response_model=CrisisReceiptResponse)
def advance_turn(payload:CrisisTransition,repo:Round3Repository=Depends(repository)): return repo.advance_turn(payload)
@router.post("/chapters/close",response_model=CrisisReceiptResponse)
def close_chapter(payload:CrisisTransition,repo:Round3Repository=Depends(repository)): return repo.close_chapter(payload)
