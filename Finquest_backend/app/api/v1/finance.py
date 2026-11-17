from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException

from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.finance import FinanceRepository
from app.schemas.finance import (
    FinancialDraft, FinancialDraftUpdate, FinancialFinalize, FinancialScenario, LoanContract,
    RoundTwoBootstrap, RoundTwoHandoff, RoundTwoResults,
)
from app.services.round_access import round_access_dependency


router = APIRouter(prefix="/round-2", tags=["round-2-finance"])
round_two_access = round_access_dependency(2)
# Read-only Round 2 data used after Round 2 is sealed.
round_three_handoff_access = round_access_dependency(3)
round_two_results_access = round_access_dependency(2, also_after=True)


def repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    _access=Depends(round_two_access),
) -> FinanceRepository:
    return FinanceRepository(connection, user)


def handoff_repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    _access=Depends(round_three_handoff_access),
) -> FinanceRepository:
    return FinanceRepository(connection, user)


def results_repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    _access=Depends(round_two_results_access),
) -> FinanceRepository:
    return FinanceRepository(connection, user)


@router.get("/scenario", response_model=FinancialScenario)
def scenario(repo: FinanceRepository = Depends(repository)):
    return repo.scenario()


@router.get("/bootstrap", response_model=RoundTwoBootstrap)
def bootstrap(repo: FinanceRepository = Depends(repository)):
    """Return released static content, official team clock, draft and receipt in one request."""
    return repo.bootstrap()


@router.get("/draft", response_model=FinancialDraft)
def draft(repo: FinanceRepository = Depends(repository)):
    return repo.draft(create=True)


@router.put("/draft", response_model=FinancialDraft)
def save_draft(payload: FinancialDraftUpdate, repo: FinanceRepository = Depends(repository)):
    return repo.save_draft(payload)


@router.post("/finalize", response_model=LoanContract)
def finalize(payload: FinancialFinalize, repo: FinanceRepository = Depends(repository)):
    return repo.finalize(payload)


@router.get("/contract", response_model=LoanContract)
def contract(repo: FinanceRepository = Depends(repository)):
    value = repo.contract()
    if not value:
        raise HTTPException(404, "No finalized Round 2 contract exists for this team.")
    return value


@router.get("/contracts/{contract_id}", response_model=LoanContract)
def contract_by_id(contract_id: UUID, repo: FinanceRepository = Depends(repository)):
    value = repo.contract(contract_id)
    if not value:
        raise HTTPException(404, "Round 2 contract not found.")
    return value


@router.get("/handoff", response_model=RoundTwoHandoff)
def handoff(repo: FinanceRepository = Depends(handoff_repository)):
    """Read-only, team-scoped Round 2 contract for the later Round 3 consumer."""
    return repo.handoff()


@router.get("/results", response_model=RoundTwoResults)
def released_results(repo: FinanceRepository = Depends(results_repository)):
    """Return this team's private evaluation only after an official results publication."""
    return repo.results_after_release()
