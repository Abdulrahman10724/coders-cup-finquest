from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, HTTPException

from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.finance import FinanceRepository
from app.schemas.finance import (
    FinancialDraft, FinancialDraftUpdate, FinancialFinalize, FinancialScenario, LoanContract,
)


router = APIRouter(prefix="/round-2", tags=["round-2-finance"])


def repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
) -> FinanceRepository:
    return FinanceRepository(connection, user)


@router.get("/scenario", response_model=FinancialScenario)
def scenario(repo: FinanceRepository = Depends(repository)):
    return repo.scenario()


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
