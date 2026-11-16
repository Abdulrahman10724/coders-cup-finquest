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


class ScoreConnection:
    def __init__(self, fail=False):
        self.fail = fail
        self.statements = []

    def execute(self, query, params=None):
        if self.fail:
            raise RuntimeError("score store unavailable")
        normalized = " ".join(query.split())
        self.statements.append((normalized, params))
        if "to_regclass" in normalized:
            return Result({"tbl": "competition_round_scores"})
        return Result()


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
        def _replay_finalized_contract(self, replay_id, team_id):
            # Replay must not re-check round openness; score/sync healing is covered elsewhere.
            assert replay_id == contract_id
            return {"id": replay_id, "score_persistence_status": "saved", "round3_assignment_sync": {"synced": True}}
    request = SimpleNamespace(idempotency_key=uuid4(), expected_revision=1)
    assert ReplayRepo(ReplayConnection(), AuthenticatedUser(id=uuid4(), email=None)).finalize(request) == {
        "id": contract_id,
        "score_persistence_status": "saved",
        "round3_assignment_sync": {"synced": True},
    }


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


def test_released_results_do_not_expose_private_targets_or_truth():
    finalized_at = object()
    class ResultsRepo(FinanceRepository):
        def contract(self, requested=None):
            return {"id": uuid4(), "receipt_code": "R2-TEST", "finalized_at": finalized_at,
                    "portfolio_evaluation": {"total_expected_net_profit": "10"}}
    class ReleasedConnection:
        def execute(self, query, params=None):
            if "results_publications" in query:
                return Result({"published_at": "2026-11-16T00:00:00Z"})
            return Result({
                "compliance_evaluation": {
                    "prohibited_financing_violations": 1,
                    "borrowers": [{"assessment_correct": True, "prohibitedRouteExists": True}],
                },
                "scoring_evaluation": {
                    "scoring_version": "round2-40-40-20-benchmark-v1",
                    "final_score": 50,
                    "benchmark_evaluation": {"borrowers": [{"effective_benchmark": "0"}]},
                    "score_breakdown": {
                        "benchmark_accuracy_points": 20,
                        "benchmark_evaluation": {"borrowers": [{"organizer_benchmark": "64"}]},
                    },
                },
            })
    result = ResultsRepo(ReleasedConnection(), AuthenticatedUser(id=uuid4(), email=None)).results_after_release()
    serialized = str(result)
    assert "effective_benchmark" not in serialized
    assert "organizer_benchmark" not in serialized
    assert "prohibitedRouteExists" not in serialized
    assert result["scoring_evaluation"]["score_breakdown"]["benchmark_accuracy_points"] == 20


def test_round2_score_persistence_is_versioned_idempotent_and_explicit():
    connection = ScoreConnection()
    result = FinanceRepository(
        connection, AuthenticatedUser(id=uuid4(), email=None)
    )._persist_round2_score(
        team_id=TEAM,
        round_id=uuid4(),
        portfolio_evaluation={"total_expected_net_profit": "20"},
        compliance_evaluation={
            "prohibited_financing_violations": 0,
            "borrowers": [{"assessment_correct": True} for _ in range(6)],
        },
        treasury_amount="400",
        total_allocated="200",
        remaining_treasury="200",
        benchmark_evaluation={"points_unrounded": "20"},
    )
    assert result["status"] == "saved"
    assert result["points"] == 60
    assert result["breakdown"]["scoring_version"] == "round2-40-40-20-benchmark-v1"
    sql = " ".join(statement for statement, _ in connection.statements)
    assert sql.count("on conflict") == 2
    assert "round2-40-40-20-benchmark-v1" in str(connection.statements)


def test_round2_score_persistence_failure_is_not_silent_and_can_be_retried(caplog):
    user = AuthenticatedUser(id=uuid4(), email=None)
    arguments = dict(
        team_id=TEAM,
        round_id=uuid4(),
        portfolio_evaluation={"total_expected_net_profit": "5"},
        compliance_evaluation={
            "prohibited_financing_violations": 0,
            "borrowers": [{"assessment_correct": True} for _ in range(6)],
        },
        treasury_amount="400",
        total_allocated="100",
        remaining_treasury="300",
        benchmark_evaluation={"points_unrounded": "5"},
    )
    failed = FinanceRepository(ScoreConnection(fail=True), user)._persist_round2_score(**arguments)
    assert failed["status"] == "pending_retry"
    assert "score persistence failed" in caplog.text

    retried = FinanceRepository(ScoreConnection(), user)._persist_round2_score(**arguments)
    assert retried["status"] == "saved"
    assert retried["points"] == 30


def test_idempotent_score_recovery_only_writes_the_missing_score_row():
    round_id = uuid4()
    contract_id = uuid4()

    class RecoveryConnection(ScoreConnection):
        def execute(self, query, params=None):
            normalized = " ".join(query.split())
            self.statements.append((normalized, params))
            if "from public.loan_contracts c" in normalized:
                return Result({
                    "portfolio_evaluation": {"total_expected_net_profit": "20"},
                    "treasury_amount": "400", "total_allocated": "200",
                    "remaining_treasury": "200", "round_id": round_id,
                    "compliance_evaluation": {
                        "prohibited_financing_violations": 0,
                        "borrowers": [{"assessment_correct": True} for _ in range(6)],
                    },
                    "scoring_evaluation": {"scoring_version": "round2-40-40-20-benchmark-v1", "benchmark_evaluation": {"points_unrounded": "20"}},
                })
            if "select 1 from public.scores" in normalized:
                return Result({"exists": 1})
            if "to_regclass" in normalized:
                return Result({"tbl": "competition_round_scores"})
            if "select 1 from public.competition_round_scores" in normalized:
                return Result(None)
            return Result()

    connection = RecoveryConnection()
    status = FinanceRepository(
        connection, AuthenticatedUser(id=uuid4(), email=None)
    )._retry_round2_score(contract_id, TEAM)
    assert status == "saved"
    writes = [sql for sql, _ in connection.statements if sql.startswith("insert into")]
    assert len(writes) == 1
    assert "public.competition_round_scores" in writes[0]
