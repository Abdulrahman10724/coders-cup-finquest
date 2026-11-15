from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException

from app.core.security import AuthenticatedUser
from app.repositories.finance import FinanceRepository


TEAM = UUID("10000000-0000-4000-8000-000000000001")
SCENARIO = UUID("49000000-0000-4000-8000-000000000001")
VERSION = UUID("48000000-0000-4000-8000-000000000001")


class Result:
    def __init__(self, row=None): self.row = row
    def fetchone(self): return self.row


class DraftConnection:
    def __init__(self, *, sealed=False): self.sealed = sealed
    def execute(self, query, params=None):
        normalized = " ".join(query.split())
        if "from public.financial_decision_drafts" in normalized and "for update" in normalized:
            return Result({"id": uuid4(), "revision": 2, "content_version_id": VERSION})
        if "from public.loan_contracts" in normalized:
            return Result({"id": uuid4()} if self.sealed else None)
        return Result()


class DraftRepo(FinanceRepository):
    def team_id(self): return TEAM
    def scenario(self): return {"id": SCENARIO, "content_version_id": VERSION}
    def _validate_evidence(self, references): pass
    def _calculation(self, scenario, allocations): return {}


def payload(expected_revision=None):
    return SimpleNamespace(allocations={}, justification="", evidence_references=[],
                           expected_revision=expected_revision)


def test_existing_draft_requires_revision_and_sealed_contract_blocks_changes():
    user = AuthenticatedUser(id=uuid4(), email="test@example.com")
    with pytest.raises(HTTPException, match="expected_revision"):
        DraftRepo(DraftConnection(), user).save_draft(payload())
    with pytest.raises(HTTPException, match="sealed"):
        DraftRepo(DraftConnection(sealed=True), user).save_draft(payload(2))


def test_idempotent_finalize_replay_does_not_require_round_to_still_be_open():
    contract_id = uuid4()
    class ReplayConnection:
        def execute(self, query, params=None): return Result({"id": contract_id})
    class ReplayRepo(FinanceRepository):
        def team_id(self): return TEAM
        def scenario(self): raise AssertionError("scenario release must not be checked for a replay")
        def contract(self, requested=None): return {"id": requested}
    request = SimpleNamespace(idempotency_key=uuid4(), expected_revision=1)
    assert ReplayRepo(ReplayConnection(), AuthenticatedUser(id=uuid4(), email=None)).finalize(request) == {"id": contract_id}


def test_new_idempotency_key_cannot_create_a_second_contract():
    sealed_id = uuid4()
    class SealedConnection:
        def execute(self, query, params=None):
            normalized = " ".join(query.split())
            if "where team_id=%s and idempotency_key=%s" in normalized:
                return Result(None)
            if "where team_id=%s and scenario_id=%s" in normalized:
                return Result({"id": sealed_id})
            return Result(None)
    class SealedRepo(FinanceRepository):
        def team_id(self): return TEAM
        def scenario(self): return {"id": SCENARIO, "content_version_id": VERSION}
    request = SimpleNamespace(idempotency_key=uuid4(), expected_revision=1)
    with pytest.raises(HTTPException) as exc:
        SealedRepo(SealedConnection(), AuthenticatedUser(id=uuid4(), email=None)).finalize(request)
    assert exc.value.detail["code"] == "ALREADY_FINALIZED"


def test_locked_round_and_unauthorized_evidence_are_rejected():
    user = AuthenticatedUser(id=uuid4(), email=None)
    class EmptyConnection:
        def execute(self, query, params=None): return Result(None)
    with pytest.raises(HTTPException, match="has not been released"):
        FinanceRepository(EmptyConnection(), user).scenario()

    class EvidenceConnection:
        def execute(self, query, params=None): return Result({"count": 0})
    class EvidenceRepo(FinanceRepository):
        def team_id(self): return TEAM
    with pytest.raises(HTTPException, match="do not belong"):
        EvidenceRepo(EvidenceConnection(), user)._validate_evidence([uuid4()])


def test_results_require_a_publication_newer_than_the_team_contract():
    finalized_at = object()
    class ResultsRepo(FinanceRepository):
        def contract(self, requested=None):
            return {"id": uuid4(), "receipt_code": "R2-TEST", "finalized_at": finalized_at,
                    "portfolio_evaluation": {}}
    class UnreleasedConnection:
        def execute(self, query, params=None):
            assert params == (finalized_at,)
            return Result(None)
    repo = ResultsRepo(UnreleasedConnection(), AuthenticatedUser(id=uuid4(), email=None))
    with pytest.raises(HTTPException) as exc:
        repo.results_after_release()
    assert exc.value.detail["code"] == "ROUND_NOT_AVAILABLE"
