"""Borrower recovery routes. Hidden negotiation state is never accepted from the client."""

import psycopg
from fastapi import APIRouter, Depends
from fastapi import HTTPException

from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.borrower_negotiation import (
    ConnectionOverrides,
    PostgresBorrowerStore,
    assign_borrower,
    list_negotiation_records,
)
from app.round3.borrowers.round2_bridge import Round2LoanRecord, import_round2_loan, sync_team_round2_loans
from app.round3.borrowers.service import BorrowerService
from app.schemas.borrower_negotiation import AssignmentSubmit, ChoiceSubmit, LoanImportSubmit, OfferSubmit, QuestionSubmit
from app.services.round_access import round_access_dependency

router = APIRouter(
    prefix="/round-3",
    tags=["round-3-borrower-negotiation"],
)
admin_router = APIRouter(prefix="/admin/round-3", tags=["round-3-borrower-admin"])
round_three_access = round_access_dependency(3)


def get_borrower_service(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
    _access=Depends(round_three_access),
) -> BorrowerService:
    store = PostgresBorrowerStore(connection, user)
    # Idempotent unlock/import from the sealed Round 2 contract before any desk read.
    with connection.transaction():
        sync_team_round2_loans(connection, store.team_id())
    return BorrowerService(store)


def require_organizer(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
) -> psycopg.Connection:
    row = connection.execute(
        "select role from private.organizer_roles where user_id=%s", (user.id,),
    ).fetchone()
    if not row:
        raise HTTPException(403, "An authorized administrative account is required.")
    return connection


@router.get("/borrowers")
def list_borrowers(service: BorrowerService = Depends(get_borrower_service)):
    return service.inbox()


@router.get("/borrowers/scores")
def team_scores(service: BorrowerService = Depends(get_borrower_service)):
    return service.team_scores()


@router.get("/borrowers/{borrower_id}")
def borrower_profile(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.profile(borrower_id)


@router.post("/borrowers/{borrower_id}/conversations")
def open_conversation(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.open_conversation(borrower_id)


@router.post("/borrowers/{borrower_id}/greeting")
def send_greeting(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.greet(borrower_id)


@router.get("/borrowers/{borrower_id}/scene")
def current_scene(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.scene(borrower_id)


@router.post("/borrowers/{borrower_id}/choices")
def submit_choice(
    borrower_id: str, payload: ChoiceSubmit, service: BorrowerService = Depends(get_borrower_service),
):
    return service.choose(borrower_id, payload.choice_id)


@router.get("/borrowers/{borrower_id}/questions")
def list_questions(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.questions(borrower_id)


@router.post("/borrowers/{borrower_id}/questions")
def ask_question(
    borrower_id: str, payload: QuestionSubmit, service: BorrowerService = Depends(get_borrower_service),
):
    return service.ask(borrower_id, payload.question_id)


@router.post("/borrowers/{borrower_id}/proceed")
def proceed_to_offer(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.proceed(borrower_id)


@router.post("/borrowers/{borrower_id}/offers")
def submit_offer(
    borrower_id: str, payload: OfferSubmit, service: BorrowerService = Depends(get_borrower_service),
):
    return service.submit_offer(
        borrower_id, payload.total_repayment, payload.immediate_payment, payload.installment_amount,
        payload.installment_count, payload.first_payment_date,
    )


@router.get("/borrowers/{borrower_id}/counteroffer")
def counteroffer(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.counteroffer(borrower_id)


@router.get("/borrowers/{borrower_id}/negotiation")
def negotiation_status(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.negotiation_status(borrower_id)


@router.post("/borrowers/{borrower_id}/negotiation")
def submit_negotiation(
    borrower_id: str, payload: ChoiceSubmit, service: BorrowerService = Depends(get_borrower_service),
):
    return service.negotiate(borrower_id, payload.choice_id)


@router.get("/borrowers/{borrower_id}/outcome")
def outcome(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.outcome(borrower_id)


@router.get("/borrowers/{borrower_id}/score")
def score(borrower_id: str, service: BorrowerService = Depends(get_borrower_service)):
    return service.score(borrower_id)


@admin_router.get("/borrower-records")
def organizer_records(connection: psycopg.Connection = Depends(require_organizer)):
    return {"records": list_negotiation_records(connection)}


@admin_router.post("/borrower-assignments")
def organizer_assignment(
    payload: AssignmentSubmit, connection: psycopg.Connection = Depends(require_organizer),
):
    assign_borrower(connection, payload.team_id, payload.borrower_id)
    return {"team_id": str(payload.team_id), "borrower_id": payload.borrower_id, "assigned": True}


@admin_router.post("/borrower-loans")
def organizer_loan_import(
    payload: LoanImportSubmit, connection: psycopg.Connection = Depends(require_organizer),
):
    import_round2_loan(ConnectionOverrides(connection), Round2LoanRecord(
        team_id=payload.team_id,
        borrower_id=payload.borrower_id,
        outstanding_balance=payload.outstanding_balance,
        original_disbursed_amount=payload.original_disbursed_amount,
    ))
    return {"team_id": str(payload.team_id), "borrower_id": payload.borrower_id, "imported": True}
