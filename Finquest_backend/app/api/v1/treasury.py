from typing import Any
from uuid import UUID

import psycopg
from fastapi import APIRouter, Depends, Query, status

from app.core.config import Settings, get_settings
from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.treasury import TreasuryRepository
from app.schemas.competition import SignedDownload
from app.schemas.finance import FinancialDraft
from app.schemas.treasury import (
    AnalysisRequest, AuditProgressUpdate, ClueRead, HearingAsk, InvestigationNote,
    NoteCreate, NoteUpdate, StrategyCompare, StrategyCreate, StrategyRecord,
    StrategyRestore, StrategyUpdate, ToolData, ToolRegistry,
    ToolReceiptCreate,
)
from app.services.storage import signed_treasury_document
from app.services.round_access import round_access_dependency


router = APIRouter(prefix="/treasury", tags=["round-2-treasury"])
round_two_access = round_access_dependency(2)


def repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    _access=Depends(round_two_access),
) -> TreasuryRepository:
    return TreasuryRepository(connection, user)


@router.get("/tools", response_model=ToolRegistry)
def tools(repo: TreasuryRepository = Depends(repository)):
    return repo.registry()


@router.post("/tools/{tool_key}/receipts", response_model=dict[str, Any])
def tool_receipt(tool_key: str, payload: ToolReceiptCreate,
                 repo: TreasuryRepository = Depends(repository)):
    return repo.record_receipt(tool_key, payload.action, payload.subject_key)


@router.get("/evidence", response_model=list[dict[str, Any]])
def evidence(repo: TreasuryRepository = Depends(repository)):
    return repo.evidence()


@router.get("/borrowers/{borrower_key}/comparisons", response_model=ToolData)
def comparisons(borrower_key: str, repo: TreasuryRepository = Depends(repository)):
    return repo.comparisons(borrower_key)


@router.get("/borrowers/{borrower_key}/history", response_model=ToolData)
def history(borrower_key: str, repo: TreasuryRepository = Depends(repository)):
    return repo.history(borrower_key)


@router.get("/borrowers/{borrower_key}/documents", response_model=ToolData)
def documents(borrower_key: str, repo: TreasuryRepository = Depends(repository)):
    return repo.documents(borrower_key)


@router.post("/documents/{document_key}/download-url", response_model=SignedDownload)
def document_download(document_key: str, repo: TreasuryRepository = Depends(repository),
                      settings: Settings = Depends(get_settings)):
    path, _filename = repo.document_source(document_key)
    return {"url": signed_treasury_document(settings, path), "expires_in": 60}


@router.get("/relationships", response_model=ToolData)
def relationships(borrower_key: str | None = None, relationship_type: str | None = None,
                  repo: TreasuryRepository = Depends(repository)):
    return repo.relationships(borrower_key, relationship_type)


@router.post("/analysis/calculate", response_model=ToolData)
def analysis(payload: AnalysisRequest, repo: TreasuryRepository = Depends(repository)):
    return repo.analyze(payload.borrower_key, payload.inputs)


@router.get("/strategies", response_model=list[StrategyRecord])
def strategies(repo: TreasuryRepository = Depends(repository)):
    return repo.strategies()


@router.post("/strategies", response_model=StrategyRecord, status_code=status.HTTP_201_CREATED)
def create_strategy(payload: StrategyCreate, repo: TreasuryRepository = Depends(repository)):
    return repo.create_strategy(payload)


@router.post("/strategies/compare", response_model=dict[str, Any])
def compare_strategies(payload: StrategyCompare, repo: TreasuryRepository = Depends(repository)):
    return repo.compare_strategies(payload.strategy_ids)


@router.put("/strategies/{strategy_id}", response_model=StrategyRecord)
def update_strategy(strategy_id: UUID, payload: StrategyUpdate, repo: TreasuryRepository = Depends(repository)):
    return repo.update_strategy(strategy_id, payload)


@router.post("/strategies/{strategy_id}/restore", response_model=FinancialDraft)
def restore_strategy(strategy_id: UUID, payload: StrategyRestore, repo: TreasuryRepository = Depends(repository)):
    return repo.restore_strategy(strategy_id, payload)


@router.get("/hearings", response_model=ToolData)
def hearings(repo: TreasuryRepository = Depends(repository)):
    return repo.hearings()


@router.post("/hearings/{question_key}/ask", response_model=dict[str, Any])
def ask(question_key: str, payload: HearingAsk, repo: TreasuryRepository = Depends(repository)):
    return repo.ask(question_key, payload.idempotency_key)


@router.get("/audits", response_model=ToolData)
def audits(repo: TreasuryRepository = Depends(repository)):
    return repo.audits()


@router.put("/audits/{item_key}/progress", response_model=dict[str, Any])
def audit_progress(item_key: str, payload: AuditProgressUpdate,
                   repo: TreasuryRepository = Depends(repository)):
    return repo.save_audit(item_key, payload)


@router.get("/clues", response_model=ToolData)
def clues(repo: TreasuryRepository = Depends(repository)):
    return repo.clues()


@router.post("/clues/{clue_key}/read", response_model=dict[str, Any])
def read_clue(clue_key: str, payload: ClueRead, repo: TreasuryRepository = Depends(repository)):
    return repo.read_clue(clue_key, payload.idempotency_key)


@router.get("/notes", response_model=list[InvestigationNote])
def notes(tool_key: str | None = Query(default=None, max_length=64),
          borrower_key: str | None = Query(default=None, max_length=100),
          repo: TreasuryRepository = Depends(repository)):
    return repo.notes(tool_key, borrower_key)


@router.post("/notes", response_model=InvestigationNote, status_code=status.HTTP_201_CREATED)
def create_note(payload: NoteCreate, repo: TreasuryRepository = Depends(repository)):
    return repo.create_note(payload)


@router.put("/notes/{note_id}", response_model=InvestigationNote)
def update_note(note_id: UUID, payload: NoteUpdate, repo: TreasuryRepository = Depends(repository)):
    return repo.update_note(note_id, payload)
