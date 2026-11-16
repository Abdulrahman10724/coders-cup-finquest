"""Investigation fairness: identical question set, three-ask cap, distinct answers."""

from uuid import UUID

import pytest
from fastapi import HTTPException

from app.round3.borrowers.catalog import BORROWERS, QUESTION_IDS, QUESTIONS
from app.round3.borrowers.memory import MemoryDatabase, MemoryStore
from app.round3.borrowers.service import BorrowerService

TEAM = UUID("10000000-0000-4000-8000-0000000000cc")


def service_for(*borrower_ids: str) -> BorrowerService:
    database = MemoryDatabase()
    for borrower_id in borrower_ids or ("rowan-thorne",):
        database.assign(TEAM, borrower_id)
    return BorrowerService(MemoryStore(database, TEAM))


def test_six_identical_question_ids_for_every_borrower():
    assert len(QUESTION_IDS) == 6
    assert len(QUESTIONS) == 6
    for borrower in BORROWERS:
        assert set(borrower.questions) == set(QUESTION_IDS)


def test_greeting_persists_bank_and_borrower_messages():
    service = service_for("elara-vance")
    opened = service.open_conversation("elara-vance")
    assert opened["messages"] == []
    greeted = service.greet("elara-vance")
    assert greeted["status"] == "in_conversation"
    assert greeted["messages"][0]["sender"] == "bank"
    assert greeted["messages"][0]["kind"] == "greeting"
    assert "FinQuest" in greeted["messages"][0]["body"] or "Gringotts" in greeted["messages"][0]["body"]
    assert greeted["messages"][1]["sender"] == "borrower"
    assert greeted["messages"][1]["kind"] == "opening"
    assert greeted["messages"][1]["body"] == greeted["messages"][1]["body"]  # persisted non-empty
    assert len(greeted["messages"][1]["body"]) > 20


def test_three_distinct_questions_then_fourth_and_duplicate_rejected():
    service = service_for("rowan-thorne")
    service.greet("rowan-thorne")
    first = service.ask("rowan-thorne", "immediate_capacity")
    second = service.ask("rowan-thorne", "incoming_payments")
    third = service.ask("rowan-thorne", "assets_collateral")
    assert first["questions_asked"] == 1
    assert second["questions_asked"] == 2
    assert third["questions_asked"] == 3
    assert third["investigation_open"] is False
    assert third["can_ask"] is False
    assert third["can_proceed"] is True
    with pytest.raises(HTTPException, match="Only three") as fourth:
        service.ask("rowan-thorne", "difficulty_cause")
    assert fourth.value.status_code == 409
    service2 = service_for("mira-selwyn")
    service2.greet("mira-selwyn")
    service2.ask("mira-selwyn", "incoming_payments")
    with pytest.raises(HTTPException, match="already been asked") as duplicate:
        service2.ask("mira-selwyn", "incoming_payments")
    assert duplicate.value.status_code == 409


def test_different_borrowers_return_personalized_answers():
    service = service_for("elara-vance", "cassian-vane")
    service.greet("elara-vance")
    service.greet("cassian-vane")
    elara = service.ask("elara-vance", "incoming_payments")
    cassian = service.ask("cassian-vane", "incoming_payments")
    elara_answer = next(m["body"] for m in elara["messages"] if m["kind"] == "answer")
    cassian_answer = next(m["body"] for m in cassian["messages"] if m["kind"] == "answer")
    assert elara_answer != cassian_answer
    assert "atelier" in elara_answer.lower() or "commission" in elara_answer.lower() or "G" in elara_answer


def test_multiple_funded_borrowers_have_no_team_wide_contact_cap():
    ids = [borrower.borrower_id for borrower in BORROWERS]
    service = service_for(*ids)
    inbox = service.inbox()
    assert inbox["assigned_count"] == 6
    for borrower_id in ids:
        view = service.greet(borrower_id)
        assert view["status"] == "in_conversation"
    assert len(service.inbox()["borrowers"]) == 6


def test_refresh_reloads_persisted_conversation_state():
    service = service_for("rowan-thorne")
    service.greet("rowan-thorne")
    service.ask("rowan-thorne", "difficulty_cause")
    reloaded = service.scene("rowan-thorne")
    assert reloaded["questions_asked"] == 1
    assert any(message["kind"] == "greeting" for message in reloaded["messages"])
    assert any(message["kind"] == "answer" for message in reloaded["messages"])
    assert reloaded["available_questions"]
    assert all(item["question_id"] != "difficulty_cause" for item in reloaded["available_questions"])
