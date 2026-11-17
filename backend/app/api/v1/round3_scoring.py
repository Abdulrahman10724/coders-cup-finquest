"""Unified Round 3 scoring endpoints. Scores are server-calculated only."""

from decimal import Decimal
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.round3_scoring import Round3ScoringRepository
from app.services.round_access import round_access_dependency

router = APIRouter(
    prefix="/round-3",
    tags=["round-3-scoring"],
)
admin_router = APIRouter(prefix="/admin/round-3", tags=["round-3-scoring-admin"])
round_three_access = round_access_dependency(3)


def get_scoring_repo(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    _access=Depends(round_three_access),
) -> Round3ScoringRepository:
    return Round3ScoringRepository(connection, user)


def require_organizer(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
) -> Round3ScoringRepository:
    row = connection.execute(
        "select role from private.organizer_roles where user_id=%s",
        (user.id,),
    ).fetchone()
    if not row:
        raise HTTPException(403, "An authorized administrative account is required.")
    return Round3ScoringRepository(connection, user)


class PlaceholderUpdate(BaseModel):
    team_id: UUID
    round_number: int = Field(ge=1, le=2)
    points: Decimal = Field(ge=0)
    source: str = "organizer_placeholder"
    notes: str | None = None
    is_placeholder: bool = True


class ScoringConfigUpdate(BaseModel):
    version: str | None = None
    asset_weights: dict | None = None
    asset_thresholds: dict | None = None
    borrower_adequacy_thresholds: dict | None = None
    round3_weights: dict | None = None
    notes: str | None = None


class RecalculateRequest(BaseModel):
    team_id: UUID | None = None


@router.get("/score-summary")
def score_summary(repo: Round3ScoringRepository = Depends(get_scoring_repo)):
    with repo.transaction():
        summary = repo.refresh_and_persist()
        return summary.payload()


@router.get("/score-breakdown")
def score_breakdown(repo: Round3ScoringRepository = Depends(get_scoring_repo)):
    with repo.transaction():
        summary = repo.refresh_and_persist()
        payload = summary.payload()
        return {
            "overall_competition_points": payload["overall_competition_points"],
            "overall_complete": payload["overall_complete"],
            "round_1": payload["round_1"],
            "round_2": payload["round_2"],
            "asset_liquidation": {
                **payload["asset_liquidation"],
                "explanation": payload["asset_liquidation"].get("components"),
            },
            "borrower_recovery": {
                **payload["borrower_recovery"],
                "explanation": payload["borrower_recovery"].get("breakdown"),
                "individuals": payload["borrower_recovery"].get("individuals"),
            },
            "round_3": {
                **payload["round_3"],
                "explanation": payload["round_3"].get("breakdown"),
            },
            "config": repo.active_config().to_payload(),
        }


@admin_router.get("/score-summaries")
def admin_score_summaries(repo: Round3ScoringRepository = Depends(require_organizer)):
    with repo.transaction():
        return {"teams": repo.list_team_summaries()}


@admin_router.put("/placeholder-points")
def admin_placeholder_points(
    payload: PlaceholderUpdate,
    repo: Round3ScoringRepository = Depends(require_organizer),
):
    with repo.transaction():
        row = repo.upsert_placeholder(
            payload.team_id,
            payload.round_number,
            payload.points,
            source=payload.source,
            notes=payload.notes,
            is_placeholder=payload.is_placeholder,
        )
        # Placeholder updates must not overwrite Round 3 component scores.
        return {"placeholder": row.payload(), "note": "Round 3 scores were not modified."}


@admin_router.put("/scoring-config")
def admin_scoring_config(
    payload: ScoringConfigUpdate,
    repo: Round3ScoringRepository = Depends(require_organizer),
):
    with repo.transaction():
        config = repo.update_config(payload.model_dump(exclude_none=True))
        return config.to_payload()


@admin_router.get("/scoring-config")
def admin_get_scoring_config(repo: Round3ScoringRepository = Depends(require_organizer)):
    return repo.active_config().to_payload()


@admin_router.post("/recalculate-scores")
def admin_recalculate(
    payload: RecalculateRequest,
    repo: Round3ScoringRepository = Depends(require_organizer),
):
    with repo.transaction():
        if payload.team_id is not None:
            summary = repo.refresh_and_persist(payload.team_id)
            return {"team_id": str(payload.team_id), "summary": summary.payload()}
        teams = repo.list_team_summaries()
        persisted = []
        for item in teams:
            summary = repo.refresh_and_persist(UUID(item["team_id"]))
            persisted.append({"team_id": item["team_id"], "summary": summary.payload()})
        return {"teams": persisted}
