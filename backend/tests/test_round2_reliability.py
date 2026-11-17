from copy import deepcopy
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException

from app.core.security import AuthenticatedUser
from app.repositories.admin import AdminRepository
from app.services.round2_ranking import assign_round2_competitive_ranks


VERSION = "round2-40-40-20-benchmark-v1"
ROUND = UUID("20000000-0000-4000-8000-000000000002")


def ranked(team, score, profit, ecl, remaining, version=VERSION):
    return {
        "team_id": UUID(team), "round_2_score": float(score),
        "_round_2_score_exact": str(score),
        "round_2_expected_net_profit": str(profit) if profit is not None else None,
        "round_2_total_ecl": str(ecl) if ecl is not None else None,
        "round_2_remaining_treasury": str(remaining) if remaining is not None else None,
        "round_2_scoring_version": version,
    }


def test_round2_ranking_applies_all_tie_breakers_without_changing_scores():
    rows = [
        ranked("00000000-0000-4000-8000-000000000006", 84, 99, 1, 300),
        ranked("00000000-0000-4000-8000-000000000005", 85, 30, 5, 100),
        ranked("00000000-0000-4000-8000-000000000004", 85, 31, 9, 10),
        ranked("00000000-0000-4000-8000-000000000003", 85, 30, 4, 10),
        ranked("00000000-0000-4000-8000-000000000002", 85, 30, 4, 20),
        ranked("00000000-0000-4000-8000-000000000001", 85, 30, 4, 20),
    ]
    original_scores = {row["team_id"]: row["round_2_score"] for row in rows}
    ordered = assign_round2_competitive_ranks(rows)
    assert [str(row["team_id"])[-1] for row in ordered] == ["4", "1", "2", "3", "5", "6"]
    assert [row["round_2_rank"] for row in ordered] == [1, 2, 2, 4, 5, 6]
    assert {row["team_id"]: row["round_2_score"] for row in rows} == original_scores


def test_round2_ranking_handles_incomplete_and_incompatible_history():
    current = ranked("00000000-0000-4000-8000-000000000001", 80, 20, 4, 100)
    missing = ranked("00000000-0000-4000-8000-000000000002", 80, None, 4, 100)
    legacy = ranked("00000000-0000-4000-8000-000000000003", 90, 40, 1, 200, "legacy-v1")
    ordered = assign_round2_competitive_ranks([legacy, missing, current])
    assert ordered[0]["team_id"] == current["team_id"]
    assert current["round_2_rank"] == 1
    assert missing["round_2_rank"] is None
    assert missing["round_2_ranking_status"] == "incomplete_tie_breaker_data"
    assert legacy["round_2_rank"] is None
    assert legacy["round_2_ranking_status"] == "incompatible_scoring_version"


class Result:
    def __init__(self, row=None, rows=None):
        self.row = row
        self.rows = rows or []

    def fetchone(self):
        return self.row

    def fetchall(self):
        return self.rows


def contract_row(*, public=True, competition=True, version=VERSION, metadata=True, team=None):
    score = "60.00"
    return {
        "contract_id": uuid4(), "team_id": team or uuid4(), "round_id": ROUND,
        "portfolio_evaluation": {"total_expected_net_profit": "20", "total_ecl": "4",
                                 "total_allocated": "200", "remaining_treasury": "200"},
        "treasury_amount": "400", "total_allocated": "200", "remaining_treasury": "200",
        "compliance_evaluation": {"prohibited_financing_violations": 0,
                                  "borrowers": [{"assessment_correct": True} for _ in range(6)]},
        "scoring_evaluation": {
            "scoring_version": version, "final_score": score,
            "benchmark_evaluation": {"points_unrounded": "20"},
            "score_breakdown": ({
                "scoring_version": VERSION, "benchmark_accuracy_points": 20,
                "financial_return_points": 20,
                "compliance_classification_points": 20, "restricted_funding_penalty": 0,
            } if metadata else {}),
        },
        "automated_score": score if public else None, "total_score": None,
        "competition_points": score if competition else None,
        "is_placeholder": False if competition else None,
        "competition_notes": f"score ({VERSION})" if competition else None,
    }


class ReconciliationConnection:
    def __init__(self, rows, *, published=False, fail_writes=False):
        self.rows = rows
        self.published = published
        self.fail_writes = fail_writes
        self.writes = []

    def execute(self, query, params=None):
        normalized = " ".join(query.split())
        if normalized.startswith("select to_regclass"):
            return Result({"comp_scores": "competition_round_scores", "tbl": "competition_round_scores"})
        if normalized.startswith("with latest as"):
            return Result(rows=deepcopy(self.rows))
        if "from public.results_publications" in normalized:
            return Result({"published": self.published})
        if normalized.startswith("insert into public.scores"):
            if self.fail_writes:
                raise RuntimeError("isolated write failure")
            self.writes.append("scores")
            team, round_id, points = params
            for row in self.rows:
                if row["team_id"] == team and row["round_id"] == round_id:
                    row["automated_score"] = str(points)
            return Result()
        if normalized.startswith("insert into public.competition_round_scores"):
            if self.fail_writes:
                raise RuntimeError("isolated write failure")
            self.writes.append("competition")
            team, points, notes = params
            for row in self.rows:
                if row["team_id"] == team:
                    row["competition_points"] = str(points)
                    row["is_placeholder"] = False
                    row["competition_notes"] = notes
            return Result()
        if normalized.startswith("insert into public.audit_logs"):
            self.writes.append("audit")
            return Result()
        return Result()


def repository(connection, role="super_admin"):
    return AdminRepository(
        connection, AuthenticatedUser(id=uuid4(), email="admin@example.test"), role
    )


def test_reconciliation_dry_run_detects_missing_rows_without_writes():
    connection = ReconciliationConnection([
        contract_row(), contract_row(public=False), contract_row(competition=False),
        contract_row(public=False, competition=False),
    ])
    result = repository(connection).reconcile_round2_scores(apply=False)
    assert result["finalized_round2_contracts_checked"] == 4
    assert result["scores_complete"] == 1
    assert result["missing_score_records"] == 3
    assert result["successfully_recovered"] == 0
    assert result["still_pending"] == 3
    assert connection.writes == []
    assert "organizer_truth" not in str(result)


def test_reconciliation_repairs_only_missing_rows_and_is_idempotent():
    connection = ReconciliationConnection([
        contract_row(public=False), contract_row(competition=False),
        contract_row(public=False, competition=False),
    ])
    first = repository(connection).reconcile_round2_scores(apply=True)
    assert first["successfully_recovered"] == 3
    assert connection.writes.count("scores") == 2
    assert connection.writes.count("competition") == 2

    second = repository(connection).reconcile_round2_scores(apply=True)
    assert second["scores_complete"] == 3
    assert second["missing_score_records"] == 0
    assert second["successfully_recovered"] == 0
    assert connection.writes.count("scores") == 2
    assert connection.writes.count("competition") == 2


def test_reconciliation_reports_failure_and_allows_retry(caplog):
    row = contract_row(public=False, competition=False)
    connection = ReconciliationConnection([row], fail_writes=True)
    failed = repository(connection).reconcile_round2_scores(apply=True)
    assert failed["failed"] == 1
    assert failed["still_pending"] == 1
    assert "score persistence failed" in caplog.text
    connection.fail_writes = False
    retried = repository(connection).reconcile_round2_scores(apply=True)
    assert retried["successfully_recovered"] == 1


def test_reconciliation_protects_published_and_incompatible_scores():
    connection = ReconciliationConnection([
        contract_row(public=False),
        contract_row(public=False, competition=False, version="legacy-v1"),
        contract_row(public=False, competition=False, metadata=False),
    ], published=True)
    result = repository(connection).reconcile_round2_scores(apply=True)
    statuses = [item["status"] for item in result["items"]]
    assert statuses == ["blocked_published_results", "manual_review", "manual_review"]
    assert result["successfully_recovered"] == 0
    assert not {"scores", "competition"}.intersection(connection.writes)


def test_reconciliation_requires_results_write_permission():
    with pytest.raises(HTTPException) as caught:
        repository(ReconciliationConnection([]), role="organizer").reconcile_round2_scores()
    assert caught.value.status_code == 403
