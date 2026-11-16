"""Participant episode routes. Hidden state is calculated on the server."""

from pydantic import BaseModel, Field
import psycopg
from fastapi import APIRouter, Depends

from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.round3.borrowers.round2_bridge import sync_team_round2_loans
from app.round3.episodes.repository import PostgresEpisodeStore
from app.round3.episodes.service import EpisodeService
from app.services.round_access import round_access_dependency

router = APIRouter(prefix="/round-3/episodes", tags=["round-3-episodes"])
round_three_access = round_access_dependency(3)


class QuestionBody(BaseModel):
    question_id: str = Field(min_length=1, max_length=40)


class ChoiceBody(BaseModel):
    option_id: str = Field(min_length=1, max_length=40)


def get_episode_service(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    _access=Depends(round_three_access),
) -> EpisodeService:
    store = PostgresEpisodeStore(connection, user)
    with connection.transaction():
        sync_team_round2_loans(connection, store.team_id())
    return EpisodeService(store)


@router.get("")
def list_episodes(service: EpisodeService = Depends(get_episode_service)):
    return service.eligible()


@router.post("/{borrower_id}")
def open_episode(borrower_id: str, service: EpisodeService = Depends(get_episode_service)):
    return service.open(borrower_id)


@router.post("/{borrower_id}/questions")
def ask_question(
    borrower_id: str, body: QuestionBody, service: EpisodeService = Depends(get_episode_service),
):
    return service.ask(borrower_id, body.question_id)


@router.post("/{borrower_id}/proceed")
def proceed(borrower_id: str, service: EpisodeService = Depends(get_episode_service)):
    return service.proceed(borrower_id)


@router.post("/{borrower_id}/choices")
def choose(borrower_id: str, body: ChoiceBody, service: EpisodeService = Depends(get_episode_service)):
    return service.choose(borrower_id, body.option_id)
