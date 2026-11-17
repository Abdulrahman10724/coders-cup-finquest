"""Round 2 finalization: hard structure vs. soft affordability, version guard,
idempotent replay, persisted 40/40/20 score and Round 3 handoff.

Drives the real ``FinanceRepository.finalize`` (and the HTTP endpoint) against an
in-memory fake connection built from the authored v4 Credit Council content.
The real financial engine, evaluator and Round 2 → Round 3 bridge all run.
"""
from __future__ import annotations

import copy
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.api.v1.finance import repository as finance_repository_dependency
from app.content.loader import load_content
from app.core.security import AuthenticatedUser
from app.main import app
from app.repositories.finance import FinanceRepository
from app.round_two.compliance import evaluate_compliance
from app.round_two.financial_engine import evaluate_loan, evaluate_portfolio
from app.services.evaluator import (
    ROUND2_SCORING_VERSION,
    compute_round2_benchmark_evaluation,
    compute_round2_evaluation,
)


CONTENT = Path(__file__).resolve().parents[2] / "competition-content"
TEAM = UUID("70000000-0000-4000-8000-000000000001")
SCENARIO_ID = UUID("71000000-0000-4000-8000-000000000001")
CONTENT_VERSION_ID = UUID("72000000-0000-4000-8000-000000000001")
ROUND_ID = UUID("20000000-0000-4000-8000-000000000002")
ROUND3_IDS = {
    "elara": "elara-vance", "rowan": "rowan-thorne", "mira": "mira-selwyn",
    "cassian": "cassian-vane", "lyra": "lyra-pendelton", "dorian": "dorian-blackwood",
}


@pytest.fixture(scope="module")
def authored():
    return next(item for item in load_content(CONTENT)
                if item.key == "round-2-treasury-400-test" and item.version == 4)


class Result:
    def __init__(self, row=None, rows=None):
        self.row, self.rows = row, rows or []

    def fetchone(self):
        return self.row

    def fetchall(self):
        return self.rows


class FakeDatabase:
    """Minimal stateful stand-in for the Postgres tables touched by finalize."""

    def __init__(self, authored, *, public=None, private=None, draft_decisions=None, revision=3):
        self.public = copy.deepcopy(public if public is not None else authored.public)
        self.private = copy.deepcopy(private if private is not None else authored.private)
        self.borrowers = [{
            "id": UUID(item["id"]), "key": item["key"], "name": item["name"],
            "requested_amount": Decimal(item["requested_amount"]),
            "minimum_loan": Decimal(item["minimum_loan"]),
            "maximum_loan": Decimal(item["maximum_loan"]),
            "dataset_id": None, "context": item["context"],
        } for item in self.public["borrowers"]]
        self.by_uuid = {item["id"]: item for item in self.borrowers}
        now = datetime.now(timezone.utc)
        self.now = now
        self.draft = {
            "id": uuid4(), "team_id": TEAM, "scenario_id": SCENARIO_ID,
            "content_version_id": CONTENT_VERSION_ID, "revision": revision,
            "decisions": draft_decisions or [], "justification": "", "evidence_references": [],
        }
        self.session = {"id": uuid4(), "team_id": TEAM, "scenario_id": SCENARIO_ID,
                        "content_version_id": CONTENT_VERSION_ID, "started_at": now,
                        "ends_at": now + timedelta(hours=1), "status": "active"}
        # The single competition clock: running, 10 minutes in.
        self.clock_state = "open"
        self.clock_started_at = now - timedelta(minutes=10)
        self.contracts: list[dict] = []
        self.lines: list[dict] = []
        self.baselines: list[dict] = []
        self.private_evaluations: list[tuple] = []
        self.scores: dict[tuple, float] = {}
        self.competition_scores: dict[UUID, float] = {}
        self.assignments: set[tuple] = set()
        self.overrides: dict[tuple, tuple] = {}
        self.writes: list[str] = []

    # -- helpers --------------------------------------------------------
    def scenario_row(self):
        return {
            "id": SCENARIO_ID, "content_version_id": CONTENT_VERSION_ID,
            "content_key": "round-2-treasury-400-test", "content_version": 4,
            "public_payload": self.public, "round_id": ROUND_ID,
            "ruleset_version": self.public["ruleset_version"],
            "currency_unit": "G", "treasury_amount": Decimal("400"),
            "amount_policy": "integer", "allow_partial": True,
            "minimum_loan": Decimal("0"), "maximum_loan": None,
            "reserve_requirement": Decimal("0"),
            "required_submission_fields": self.public["required_submission_fields"],
            "round_status": "open", "starts_at": None, "ends_at": self.now + timedelta(hours=2),
        }

    def _contract_with_baseline(self, contract):
        baseline = next((b for b in self.baselines if b["source_contract_id"] == contract["id"]), None)
        return {**contract, "baseline_id": baseline["id"] if baseline else None}

    # -- psycopg-like API ------------------------------------------------
    def execute(self, query, params=None):
        q = " ".join(query.split())
        if q.startswith(("insert", "update", "delete", "with")):
            self.writes.append(q.split("(")[0][:80])
        if "from public.team_members" in q:
            return Result({"team_id": TEAM, "team_name": "E2E Team"})
        if "pg_advisory_xact_lock" in q:
            return Result({})
        if "from public.loan_contracts where team_id=%s and idempotency_key=%s" in q:
            match = next((c for c in self.contracts if c["idempotency_key"] == params[1]), None)
            return Result({"id": match["id"]} if match else None)
        if "from public.financial_scenarios s" in q:
            return Result(self.scenario_row())
        if "from public.financial_borrowers where scenario_id" in q:
            return Result(rows=self.borrowers)
        if q.startswith("select id from public.loan_contracts where team_id=%s and scenario_id=%s"):
            return Result({"id": self.contracts[0]["id"]} if self.contracts else None)
        if "from public.financial_decision_drafts" in q:
            return Result(dict(self.draft) if self.draft is not None else None)
        if q.startswith("select * from public.round2_team_sessions"):
            return Result(dict(self.session))
        if "join public.round_runtime_controls c on c.round_id = r.id" in q:
            return Result(rows=[{
                "round_id": uuid4(), "sequence": seq, "slug": f"round-{seq}", "title": f"Round {seq}",
                "round_status": "open", "starts_at": self.clock_started_at, "ends_at": None,
                "state": self.clock_state, "revision": 4, "started_at": self.clock_started_at, "paused_at": None,
                "accumulated_pause_seconds": 0, "extension_seconds": 0, "updated_at": self.now,
            } for seq in (1, 2, 3)])
        if q.startswith("update public.round2_team_sessions set status=%s"):
            self.session["status"] = params[0]
            return Result(dict(self.session))
        if "select now() server_now" in q:
            return Result({"server_now": self.now})
        if "private.competition_content_private" in q:
            return Result({"private_payload": self.private} if self.private is not None else None)
        if q.startswith("insert into public.loan_contracts"):
            (cid, team, scenario, cv, revision, key, unit, treasury, total, remaining, util,
             justification, evidence, schema, ruleset, receipt, decisions, portfolio) = params
            row = {"id": cid, "team_id": team, "scenario_id": scenario, "content_version_id": cv,
                   "draft_revision": revision, "idempotency_key": key, "currency_unit": unit,
                   "treasury_amount": treasury, "total_allocated": total, "remaining_treasury": remaining,
                   "treasury_utilization": util, "justification": justification,
                   "evidence_references": evidence.obj, "evaluation_status": "pending",
                   "finalized_at": self.now, "schema_version": schema, "ruleset_version": ruleset,
                   "receipt_code": receipt, "participant_decisions": decisions.obj,
                   "portfolio_evaluation": portfolio.obj}
            self.contracts.append(row)
            return Result(row)
        if q.startswith("insert into public.loan_contract_lines"):
            assert len(params) % 14 == 0
            for start in range(0, len(params), 14):
                (cid, bid, scenario, requested, approved, shortfall, decision, rate, months,
                 participant, authoritative, compliance, citations, attestation) = params[start:start + 14]
                self.lines.append({"contract_id": cid, "borrower_id": bid, "requested_amount": requested,
                       "approved_amount": approved, "shortfall": shortfall, "decision": decision,
                       "annual_interest_rate": rate, "duration_months": months,
                       "participant_calculations": participant.obj,
                       "authoritative_calculations": authoritative.obj,
                       "compliance_assessment": compliance, "evidence_citations": citations.obj,
                       "attestation": attestation})
            return Result()
        if q.startswith("with evaluation as ( insert into private.round2_contract_evaluations"):
            self.private_evaluations.append((params[0], params[1].obj, params[2].obj))
            self.session["status"] = "finalized"
            return Result()
        if q.startswith("insert into public.round3_financial_baselines"):
            row = {"id": uuid4(), "source_contract_id": params[1]}
            self.baselines.append(row)
            return Result(row)
        if q.startswith("insert into private.round2_contract_evaluations"):
            self.private_evaluations.append((params[0], params[1].obj, params[2].obj))
            return Result()
        if q.startswith("update public.round2_team_sessions set status='finalized'"):
            self.session["status"] = "finalized"
            return Result()
        if q.startswith("insert into public.audit_logs"):
            return Result()
        if q.startswith("update public.financial_decision_drafts set allocations"):
            (allocations, _justification, _evidence, decisions, interface_state, _graph, _user, _id) = params
            self.draft = {**self.draft, "allocations": allocations.obj, "revision": self.draft["revision"] + 1,
                          "decisions": decisions.obj if decisions is not None else self.draft["decisions"],
                          "interface_state": interface_state.obj, "graph_progress": {},
                          "updated_at": self.now}
            return Result(dict(self.draft))
        if q.startswith("insert into public.scores"):
            self.scores[(params[0], params[1])] = params[2]
            return Result()
        if "to_regclass('public.competition_round_scores')" in q:
            return Result({"tbl": "competition_round_scores"})
        if q.startswith("insert into public.competition_round_scores"):
            self.competition_scores[params[0]] = params[1]
            return Result()
        # Round 2 → Round 3 bridge.
        if q.startswith("select id from public.loan_contracts where team_id = %s order by finalized_at desc"):
            return Result({"id": self.contracts[-1]["id"]} if self.contracts else None)
        if "from public.loan_contract_lines l join public.financial_borrowers fb on fb.id = l.borrower_id" in q:
            rows = [{"borrower_key": self.by_uuid[line["borrower_id"]]["key"], **line}
                    for line in self.lines if line["contract_id"] == params[0]]
            return Result(rows=rows)
        if q.startswith("insert into public.round3_team_loan_overrides"):
            for borrower_id, outstanding, disbursed in zip(params[1], params[2], params[3]):
                self.overrides[(params[0], borrower_id)] = (outstanding, disbursed)
            return Result()
        if q.startswith("insert into public.round3_borrower_assignments"):
            for borrower_id in params[1]:
                self.assignments.add((params[0], borrower_id))
            return Result()
        if q.startswith("delete from public.round3_borrower_assignments"):
            for borrower_id in params[1]:
                self.assignments.discard((params[0], borrower_id))
            return Result()
        if q.startswith("delete from public.round3_team_loan_overrides"):
            for borrower_id in params[1]:
                self.overrides.pop((params[0], borrower_id), None)
            return Result()
        # Replay path.
        if q.startswith("select c.*,b.id baseline_id from public.loan_contracts c"):
            match = next((c for c in self.contracts if c["id"] == params[0]), None)
            return Result(self._contract_with_baseline(match) if match else None)
        if "from public.loan_contract_lines l join public.financial_borrowers fb on fb.id=l.borrower_id" in q:
            rows = [{"borrower_key": self.by_uuid[line["borrower_id"]]["key"], **line}
                    for line in self.lines if line["contract_id"] == params[0]]
            return Result(rows=rows)
        if "left join private.round2_contract_evaluations e" in q:
            contract = next(c for c in self.contracts if c["id"] == params[0])
            evaluation = next((e for e in self.private_evaluations if e[0] == params[0]), None)
            return Result({**contract, "round_id": ROUND_ID,
                           "compliance_evaluation": evaluation[1] if evaluation else None,
                           "scoring_evaluation": evaluation[2] if evaluation else None})
        if q.startswith("select 1 from public.scores"):
            return Result({"x": 1} if (params[0], params[1]) in self.scores else None)
        if q.startswith("select 1 from public.competition_round_scores"):
            return Result({"x": 1} if params[0] in self.competition_scores else None)
        raise AssertionError(f"Unexpected SQL in fake database: {q[:160]}")


class Payload:
    def __init__(self, key=None, revision=3):
        self.idempotency_key = key or uuid4()
        self.expected_revision = revision


def decisions_for(authored, allocations: dict[str, int], *, rate=10, months=6, labels=None):
    truth = authored.private["organizer_truth"]
    result = []
    for item in authored.public["borrowers"]:
        key = item["key"]
        amount = allocations.get(key, 0)
        correct = ("Restricted under the published policy" if truth[key]["prohibitedRouteExists"]
                   else "Eligible under the published policy")
        result.append({
            "borrower_id": key,
            "rejected": amount == 0,
            "allocation": str(amount),
            "annual_interest_rate": None if amount == 0 else str(rate),
            "rate_confirmed": amount > 0,
            "duration_months": None if amount == 0 else months,
            "compliance_assessment": (labels or {}).get(key, correct),
            "manual_calculations": {},
            "recheck_flags": {},
            "evidence_citations": [],
            "evidence_pins": [],
            "attestation": "Team seal",
            "justification": "Sized from FCF, payment burden and the dossier evidence.",
            "saved": True,
        })
    return result


BENCHMARK = {"elara": 55, "rowan": 64, "mira": 59, "cassian": 68, "lyra": 69, "dorian": 0}


def finalize(authored, allocations, **database_options):
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, allocations), **database_options)
    repo = FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None))
    return db, repo, repo.finalize(Payload())


VALID_PORTFOLIOS = {
    "elara_55_benchmark": dict(BENCHMARK),
    "elara_110_high_risk": {**BENCHMARK, "elara": 110},
    "rowan_80": {**BENCHMARK, "rowan": 80},
    "mira_95": {**BENCHMARK, "mira": 95},
    "cassian_120": {**BENCHMARK, "cassian": 120},
    "lyra_85": {**BENCHMARK, "lyra": 85},
    "dorian_100": {**BENCHMARK, "rowan": 0, "dorian": 100},
    "all_rejected": {key: 0 for key in BENCHMARK},
}


@pytest.mark.parametrize("name", VALID_PORTFOLIOS)
def test_structurally_valid_portfolios_finalize_score_and_hand_off(authored, name):
    allocations = VALID_PORTFOLIOS[name]
    assert sum(allocations.values()) <= 400
    db, _repo, receipt = finalize(authored, allocations)

    # Contract and six lines persisted with real allocations / rate / duration.
    assert len(db.contracts) == 1 and len(db.lines) == 6
    persisted = {db.by_uuid[line["borrower_id"]]["key"]: line for line in db.lines}
    for key, amount in allocations.items():
        assert persisted[key]["approved_amount"] == Decimal(amount)
        assert persisted[key]["decision"] == ("APPROVED" if amount else "REJECTED")
        if amount:
            assert persisted[key]["annual_interest_rate"] == "10"
            assert persisted[key]["duration_months"] == 6
    assert receipt["receipt_code"].startswith("R2-")
    assert receipt["score_persistence_status"] == "saved"

    # Authoritative private scoring with the active version; burden never blocks.
    _cid, compliance, scoring = db.private_evaluations[0]
    assert scoring["scoring_version"] == ROUND2_SCORING_VERSION
    assert scoring["affordability_evaluation"]["blocks_finalization"] is False
    assert scoring["affordability_evaluation"]["policy"] == "soft_reference"
    assert db.scores[(TEAM, ROUND_ID)] == scoring["final_score"]
    assert db.competition_scores[TEAM] == scoring["final_score"]
    assert 0 <= scoring["final_score"] <= 100

    # Round 3: only positively funded borrowers unlocked, using the actual principal.
    funded = {ROUND3_IDS[key] for key, amount in allocations.items() if amount > 0}
    assert {borrower for _team, borrower in db.assignments} == funded
    for key, amount in allocations.items():
        override = db.overrides.get((TEAM, ROUND3_IDS[key]))
        if amount:
            assert override is not None and override[1] == Decimal(amount)
        else:
            assert override is None
    assert receipt["round3_assignment_sync"]["synced"] is True


def test_high_burden_loans_are_recorded_as_soft_risk_signals(authored):
    db, _repo, _ = finalize(authored, {**BENCHMARK, "elara": 110})
    scoring = db.private_evaluations[0][2]
    stretched = scoring["affordability_evaluation"]["stretched_borrowers"]
    assert "elara" in stretched
    elara = next(b for b in scoring["affordability_evaluation"]["borrowers"] if b["borrower_id"] == "elara")
    assert Decimal(elara["payment_burden_percent"]) > 40
    assert elara["financially_eligible"] is False


def test_soft_burden_does_not_change_risk_math_or_scoring(authored):
    allocations = {**BENCHMARK, "elara": 110, "rowan": 80}
    db, _repo, _ = finalize(authored, allocations)
    rules = authored.public["financial_rules"]
    borrowers = [item["context"] for item in authored.public["borrowers"]]
    decisions = decisions_for(authored, allocations)
    expected_portfolio = evaluate_portfolio(borrowers, decisions, rules)

    elara_line = next(l for l in db.lines if db.by_uuid[l["borrower_id"]]["key"] == "elara")
    direct = evaluate_loan(borrowers[0], 110, 10, 6, rules)
    for field in ("adjusted_pd_percent", "lgd_percent", "ecl", "expected_net_profit", "monthly_instalment"):
        assert Decimal(str(elara_line["authoritative_calculations"][field])) == direct[field]

    compliance = evaluate_compliance(decisions, authored.private["organizer_truth"])
    benchmark = compute_round2_benchmark_evaluation(
        decisions, authored.public["borrowers"],
        authored.private["organizer_benchmarks"], authored.private["organizer_truth"])
    expected_score, breakdown = compute_round2_evaluation(
        portfolio_evaluation={k: (str(v) if isinstance(v, Decimal) else v) for k, v in expected_portfolio.items()},
        compliance_evaluation=compliance, treasury_amount=Decimal("400"),
        benchmark_evaluation=benchmark)
    scoring = db.private_evaluations[0][2]
    assert scoring["final_score"] == expected_score
    # Rowan and Lyra are officially prohibited and both funded: −10 each.
    assert breakdown["restricted_borrowers_funded"] == 2
    assert scoring["score_breakdown"]["restricted_funding_penalty"] == 20.0


@pytest.mark.parametrize("allocations,code", [
    ({**BENCHMARK, "elara": 111}, "INVALID_ALLOCATION"),
    ({"elara": 110, "rowan": 80, "mira": 95, "cassian": 116, "lyra": 0, "dorian": 0}, "TREASURY_EXCEEDED"),
])
def test_hard_structural_errors_reject_with_zero_inserts(authored, allocations, code):
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, allocations))
    repo = FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None))
    with pytest.raises(HTTPException) as exc:
        repo.finalize(Payload())
    assert exc.value.status_code == 422
    assert exc.value.detail["code"] == code
    assert db.writes == [] and not db.contracts and not db.scores


def test_invalid_rate_and_duration_still_reject(authored):
    decisions = decisions_for(authored, BENCHMARK)
    decisions[0]["annual_interest_rate"] = "21"
    db = FakeDatabase(authored, draft_decisions=decisions)
    with pytest.raises(HTTPException) as exc:
        FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    assert exc.value.detail["code"] == "INVALID_RATE" and db.writes == []


def _legacy_public(authored):
    public = copy.deepcopy(authored.public)
    public["scoring_policy"]["version"] = "r2-ranking-v1"
    return public


@pytest.mark.parametrize("variant", ["legacy_v2_policy", "missing_benchmarks", "missing_truth",
                                     "partial_benchmarks", "missing_private_row"])
def test_incompatible_scenario_content_returns_409_with_zero_inserts(authored, variant):
    options: dict = {}
    if variant == "legacy_v2_policy":
        options["public"] = _legacy_public(authored)
        options["private"] = {"evaluation": authored.private.get("evaluation", {}),
                              "organizer_truth": authored.private["organizer_truth"]}
    elif variant == "missing_benchmarks":
        options["private"] = {k: v for k, v in authored.private.items() if k != "organizer_benchmarks"}
    elif variant == "missing_truth":
        options["private"] = {k: v for k, v in authored.private.items() if k != "organizer_truth"}
    elif variant == "partial_benchmarks":
        private = copy.deepcopy(authored.private)
        private["organizer_benchmarks"].pop("dorian")
        options["private"] = private
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, {**BENCHMARK, "elara": 110}), **options)
    if variant == "missing_private_row":
        db.private = None
    repo = FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None))
    with pytest.raises(HTTPException) as exc:
        repo.finalize(Payload())
    assert exc.value.status_code == 409
    assert exc.value.detail["code"] == "SCENARIO_VERSION_UNSUPPORTED"
    assert "v4" in exc.value.detail["message"]
    assert db.writes == [] and not db.contracts and not db.scores and not db.assignments


def test_same_idempotency_key_replay_creates_nothing_new(authored):
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, {**BENCHMARK, "cassian": 120}))
    repo = FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None))
    payload = Payload()
    first = repo.finalize(payload)
    snapshot = (len(db.contracts), len(db.lines), len(db.baselines), len(db.private_evaluations),
                dict(db.scores), dict(db.competition_scores), set(db.assignments))
    second = FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(payload)
    assert second["id"] == first["id"] and second["receipt_code"] == first["receipt_code"]
    assert (len(db.contracts), len(db.lines), len(db.baselines), len(db.private_evaluations),
            dict(db.scores), dict(db.competition_scores), set(db.assignments)) == snapshot
    # A different key after sealing is a conflict, never a second contract.
    with pytest.raises(HTTPException) as exc:
        FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    assert exc.value.status_code == 409 and exc.value.detail["code"] == "ALREADY_FINALIZED"
    assert len(db.contracts) == 1


def test_stale_revision_is_rejected_before_any_insert(authored):
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, BENCHMARK), revision=5)
    with pytest.raises(HTTPException) as exc:
        FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload(revision=4))
    assert exc.value.detail["code"] == "DRAFT_CONFLICT" and db.writes == []


# ---------------------------------------------------------------- HTTP endpoint

def _client_for(db):
    app.dependency_overrides[finance_repository_dependency] = (
        lambda: FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None))
    )
    return TestClient(app)


def test_finalize_endpoint_accepts_high_risk_portfolio(authored):
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, {**BENCHMARK, "elara": 110, "rowan": 80}))
    try:
        response = _client_for(db).post("/api/v1/round-2/finalize",
                                        json={"idempotency_key": str(uuid4()), "expected_revision": 3})
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["receipt_code"].startswith("R2-")
    assert len(body["lines"]) == 6
    elara = next(line for line in body["lines"] if line["borrower_key"] == "elara")
    assert Decimal(elara["approved_amount"]) == Decimal("110")
    # Participant receipt never carries private organizer benchmarks or truth.
    assert "organizer_benchmarks" not in response.text
    assert "effective_benchmark" not in response.text
    assert "prohibitedRouteExists" not in response.text


def test_finalize_endpoint_reports_structured_errors(authored):
    over = {"elara": 110, "rowan": 80, "mira": 95, "cassian": 116, "lyra": 0, "dorian": 0}
    cases = [
        (FakeDatabase(authored, draft_decisions=decisions_for(authored, over)), 422, "TREASURY_EXCEEDED"),
        (FakeDatabase(authored, public=_legacy_public(authored),
                      draft_decisions=decisions_for(authored, BENCHMARK)), 409, "SCENARIO_VERSION_UNSUPPORTED"),
    ]
    for db, status, code in cases:
        try:
            response = _client_for(db).post("/api/v1/round-2/finalize",
                                            json={"idempotency_key": str(uuid4()), "expected_revision": 3})
        finally:
            app.dependency_overrides.clear()
        assert response.status_code == status
        assert response.json()["error"]["code"] == code
        assert not db.contracts


# ---------------------------------------------------------------- scoring

def _benchmark_points(authored, elara_allocation):
    decisions = decisions_for(authored, {**BENCHMARK, "elara": elara_allocation})
    result = compute_round2_benchmark_evaluation(
        decisions, authored.public["borrowers"],
        authored.private["organizer_benchmarks"], authored.private["organizer_truth"])
    line = next(item for item in result["borrowers"] if item["borrower_id"] == "elara")
    return Decimal(line["accuracy_points_unrounded"])


def test_elara_benchmark_accuracy_is_linear_and_monotonic(authored):
    full = Decimal("40") / Decimal("6")
    points = {amount: _benchmark_points(authored, amount) for amount in (55, 54, 53, 65, 110)}
    assert points[55] == full
    assert points[55] > points[54] > points[53]
    step = full / Decimal(55)
    tolerance = Decimal("1e-20")
    assert abs((points[55] - points[54]) - step) < tolerance
    assert abs((points[54] - points[53]) - step) < tolerance
    assert abs(points[65] - full * (1 - Decimal(10) / Decimal(55))) < tolerance
    assert points[110] == 0
    assert all(0 <= value <= full for value in points.values())


def test_profit_aggregates_negative_lines_and_caps_at_forty():
    capped, breakdown = compute_round2_evaluation({"total_expected_net_profit": "95"}, None)
    assert breakdown["financial_return_points"] == 40.0
    half, _ = compute_round2_evaluation({"total_expected_net_profit": "20"}, None)
    assert half == 20.0
    negative, breakdown = compute_round2_evaluation({"total_expected_net_profit": "-5"}, None)
    assert breakdown["financial_return_points"] == 0.0 and negative == 0.0


def test_compliance_points_and_prohibited_penalty_clamp(authored):
    labels_wrong = {key: "Insufficient evidence for a definitive conclusion" for key in BENCHMARK}
    decisions = decisions_for(authored, {**BENCHMARK}, labels=labels_wrong)
    compliance = evaluate_compliance(decisions, authored.private["organizer_truth"])
    score, breakdown = compute_round2_evaluation({"total_expected_net_profit": "0"}, compliance)
    assert breakdown["compliance_classification_points"] == 0.0
    # Rowan and Lyra are officially prohibited and funded at benchmark → −20, clamped to 0.
    assert breakdown["restricted_borrowers_funded"] == 2 and score == 0.0
    correct = evaluate_compliance(decisions_for(authored, {key: 0 for key in BENCHMARK}),
                                  authored.private["organizer_truth"])
    score, breakdown = compute_round2_evaluation({"total_expected_net_profit": "0"}, correct)
    assert breakdown["compliance_classification_points"] == 20.0
    assert breakdown["restricted_borrowers_funded"] == 0


# ---------------------------------------------------------------- content

def test_authored_v3_scenario_is_publishable_for_active_scorer(authored):
    from app.round_two.allocation_policy import require_active_scoring_content

    assert authored.public["scoring_policy"]["version"] == ROUND2_SCORING_VERSION
    keys = [item["key"] for item in authored.public["borrowers"]]
    assert set(authored.private["organizer_benchmarks"]) == set(keys)
    assert set(authored.private["organizer_truth"]) == set(keys)
    assert "organizer_benchmarks" not in authored.public and "organizer_truth" not in authored.public
    require_active_scoring_content(authored.public, authored.private, keys)


def test_bootstrap_sealing_flag_is_participant_safe(authored):
    from app.round_two.allocation_policy import sealing_availability

    keys = [item["key"] for item in authored.public["borrowers"]]
    ready = sealing_availability(authored.public, authored.private, keys)
    assert ready == {"available": True, "code": None, "message": None}
    blocked = sealing_availability(_legacy_public(authored), authored.private, keys)
    assert blocked["available"] is False
    assert blocked["code"] == "SCENARIO_VERSION_UNSUPPORTED"
    # Only the flag/code/message leave the server — never benchmarks or truth.
    assert set(blocked) == {"available", "code", "message"}


def test_v3_is_selected_by_the_publisher_with_its_own_borrowers(monkeypatch, authored):
    """Simulate the admin publish path end-to-end without touching Supabase."""
    from app.content.loader import publication_plan
    from app.core.config import Settings
    from scripts import content as publisher

    items = load_content(CONTENT)
    plan = publication_plan(items)
    entries = plan["items"] if isinstance(plan, dict) else plan
    publishing = {(item["key"], item["version"]) for item in entries if item["action"] == "publish"}
    assert ("round-2-treasury-400-test", 4) in publishing

    # v4 must not reuse the borrower ids already published with v2/v3, or the
    # publisher's "on conflict(id) do nothing" would leave v4 with no borrowers.
    legacy_v2_ids = {f"66000000-0000-4000-8000-00000000000{i}" for i in range(1, 7)}
    legacy_v2_ids |= {f"66000000-0000-4000-8000-00000000003{i}" for i in range(1, 7)}
    v3_ids = {item["id"] for item in authored.public["borrowers"]}
    assert len(v3_ids) == 6 and not (v3_ids & legacy_v2_ids)

    class Bucket:
        def download(self, _target): raise FileNotFoundError
        def upload(self, *_args, **_kwargs): return None

    class Storage:
        def from_(self, _name): return Bucket()

    class Client:
        storage = Storage()

    executed: list[tuple[str, tuple]] = []

    class Conn:
        def __enter__(self): return self
        def __exit__(self, *_exc): return False
        def execute(self, query, params=()):
            q = " ".join(query.split())
            executed.append((q, params))
            if q.startswith("select id,checksum from public.competition_content_versions"):
                match = next(i for i in items if i.key == params[0] and i.version == params[1])
                return Result({"id": match.id, "checksum": match.checksum})
            if q.startswith("select id from public.rounds"):
                return Result(None)
            if q.startswith("select round_id,storage_path,version,sha256 from public.datasets"):
                match = next(i for i in items if i.id == params[0])
                inserted = next(p for qq, p in executed if qq.startswith("insert into public.datasets") and p[0] == params[0])
                return Result({"round_id": inserted[2], "storage_path": inserted[3], "version": match.version, "sha256": inserted[9]})
            if q.startswith("select id from public.challenges where slug"):
                return Result(None)
            if q.startswith("select c.id,c.round_id from public.challenges"):
                return Result({"id": params[0], "round_id": uuid4()})
            return Result(None)

    monkeypatch.setattr(publisher, "create_client", lambda *_a, **_k: Client())
    monkeypatch.setattr(publisher, "_database", lambda _settings: Conn())
    settings = Settings(supabase_url="https://projref.supabase.co", supabase_secret_key="x",
                        database_url="postgresql://local/test")
    published = publisher.publish(settings, items, "projref")
    assert {"key": "round-2-treasury-400-test", "version": 4, "id": str(authored.id)} in published

    archived = [p for q, p in executed if q.startswith("update public.competition_content_versions set state='archived'")]
    assert ("round-2-treasury-400-test", authored.id) in archived  # the live v2 gets archived
    scenario_rows = [p for q, p in executed if q.startswith("insert into public.financial_scenarios")]
    assert [row[0] for row in scenario_rows] == [authored.id]
    borrower_rows = [p for q, p in executed if q.startswith("insert into public.financial_borrowers")]
    assert {str(row[0]) for row in borrower_rows} == v3_ids
    assert {row[1] for row in borrower_rows} == {authored.id}
    private_rows = [p for q, p in executed if q.startswith("insert into private.competition_content_private") and p[0] == authored.id]
    assert set(private_rows[0][1].obj) >= {"organizer_benchmarks", "organizer_truth"}


def _draft_payload(decisions, *, revision=3, answers=None):
    from app.schemas.finance import FinancialDraftUpdate
    game_state = {"borrowers": {"elara": {"investigationAnswers": answers or {}}}}
    return FinancialDraftUpdate(allocations={}, expected_revision=revision, decisions=decisions,
                                interface_state={"game_state": game_state}, scenario_version=4)


def test_draft_saves_in_progress_values_that_finalization_would_reject(authored):
    """A half-finished workspace must always persist; limits apply at sealing."""
    over = {"elara": 111, "rowan": 140, "mira": 95, "cassian": 120, "lyra": 85, "dorian": 100}
    decisions = decisions_for(authored, over)
    db = FakeDatabase(authored, draft_decisions=decisions)
    repo = FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None))
    # Legacy drafts may still carry answers from the retired question module: ignored, not rejected.
    saved = repo.save_draft(_draft_payload(decisions, answers={"R2-ELARA-Q01": "24 G (half typed", "OLD": "x"}))
    assert saved["revision"] == 4
    assert saved["calculations"]["total_allocated"] == Decimal(sum(over.values()))
    assert saved["calculations"]["remaining_treasury"] == Decimal(400 - sum(over.values()))
    # ...but the same decisions can never be sealed.
    with pytest.raises(HTTPException) as exc:
        FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload(revision=4))
    assert exc.value.status_code == 422 and not db.contracts


def test_draft_still_rejects_structurally_invalid_workspace(authored):
    decisions = decisions_for(authored, BENCHMARK)
    decisions[0]["evidence_pins"] = ["DOC-ROW-01"]  # Rowan's document cited on Elara's slip
    db = FakeDatabase(authored, draft_decisions=decisions)
    with pytest.raises(HTTPException) as exc:
        FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).save_draft(_draft_payload(decisions))
    assert exc.value.detail["code"] == "INVALID_DOCUMENT"


def test_sealing_never_requires_investigation_answers(authored):
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, BENCHMARK))
    db.draft["interface_state"] = {}
    FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    assert len(db.contracts) == 1

# ---------------------------------------------------------------- Round 2 UX rules

def test_rejected_decision_keeps_the_teams_compliance_choice(authored):
    """Reject = 0 G, no rate/duration; the team's own classification is kept and scored."""
    decisions = decisions_for(authored, {**BENCHMARK, "rowan": 0})
    for item in decisions:
        if item["rejected"]:
            item.update(attestation="", rate_confirmed=False,
                        annual_interest_rate=None, duration_months=None)
    # Rowan: Restricted (correct). Dorian: rejected on affordability, still Eligible (correct).
    db = FakeDatabase(authored, draft_decisions=decisions)
    FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    persisted = {db.by_uuid[line["borrower_id"]]["key"]: line for line in db.lines}
    assert persisted["rowan"]["compliance_assessment"] == "Restricted under the published policy"
    assert persisted["dorian"]["compliance_assessment"] == "Eligible under the published policy"
    for key in ("rowan", "dorian"):
        assert persisted[key]["decision"] == "REJECTED"
        assert persisted[key]["approved_amount"] == Decimal("0")
        assert persisted[key]["annual_interest_rate"] is None and persisted[key]["duration_months"] is None
        assert persisted[key]["attestation"] == "E2E Team"
    compliance = {item["borrower_id"]: item for item in db.private_evaluations[0][1]["borrowers"]}
    assert compliance["rowan"]["assessment_correct"] is True      # officially prohibited
    assert compliance["dorian"]["assessment_correct"] is True     # officially eligible


def test_rejected_legacy_decision_without_classification_falls_back_to_restricted(authored):
    decisions = decisions_for(authored, BENCHMARK)
    dorian = next(item for item in decisions if item["borrower_id"] == "dorian")
    dorian["compliance_assessment"] = None
    db = FakeDatabase(authored, draft_decisions=decisions)
    FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    persisted = {db.by_uuid[line["borrower_id"]]["key"]: line for line in db.lines}
    assert persisted["dorian"]["compliance_assessment"] == "Restricted under the published policy"


@pytest.mark.parametrize("text", ["", "   ", "Too short."])
def test_missing_written_justification_rejects_with_zero_inserts(authored, text):
    decisions = decisions_for(authored, BENCHMARK)
    decisions[2]["justification"] = text
    db = FakeDatabase(authored, draft_decisions=decisions)
    with pytest.raises(HTTPException) as exc:
        FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    assert exc.value.detail["code"] == "JUSTIFICATION_REQUIRED" and db.writes == []


def test_approved_decision_without_compliance_rejects(authored):
    decisions = decisions_for(authored, BENCHMARK)
    decisions[0]["compliance_assessment"] = None
    db = FakeDatabase(authored, draft_decisions=decisions)
    with pytest.raises(HTTPException) as exc:
        FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    assert exc.value.detail["code"] == "INVALID_BORROWER" and db.writes == []
    assert "rowan-thorne" not in {borrower for _team, borrower in db.assignments}
    assert "dorian-blackwood" not in {borrower for _team, borrower in db.assignments}


@pytest.mark.parametrize("label", [
    "Eligible under the published policy",
    "Restricted under the published policy",
    "Insufficient evidence for a definitive conclusion",
])
def test_any_classification_with_a_positive_allocation_finalizes(authored, label):
    labels = {key: label for key in BENCHMARK}
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, {**BENCHMARK, "rowan": 70}, labels=labels))
    FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    rowan = next(line for line in db.lines if db.by_uuid[line["borrower_id"]]["key"] == "rowan")
    assert rowan["approved_amount"] == Decimal("70") and rowan["compliance_assessment"] == label
    # Funding the officially prohibited Rowan still costs the −10 penalty regardless of label.
    assert db.private_evaluations[0][2]["score_breakdown"]["restricted_borrowers_funded"] >= 1


def test_custom_signature_is_kept_and_cannot_change_team_identity(authored):
    decisions = decisions_for(authored, BENCHMARK)
    decisions[0]["attestation"] = "Team Impostor"
    db = FakeDatabase(authored, draft_decisions=decisions)
    FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None)).finalize(Payload())
    elara = next(line for line in db.lines if db.by_uuid[line["borrower_id"]]["key"] == "elara")
    assert elara["attestation"] == "Team Impostor"   # free text the team chose
    assert db.contracts[0]["team_id"] == TEAM         # identity comes from authentication only


# --------------------------------------------------------------- time-up auto-submit
def _time_up_db(authored, decisions):
    db = FakeDatabase(authored, draft_decisions=decisions)
    db.clock_state = "closed"
    return db, FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None))


def test_time_up_seals_completed_decisions_and_records_the_rest_as_not_funded(authored):
    full = {item["borrower_id"]: item for item in decisions_for(authored, {"elara": 55, "mira": 59})}
    unfinished = {**full["mira"], "saved": False}  # the team never sealed Mira's slip
    db, repo = _time_up_db(authored, [full["elara"], unfinished])

    receipt = repo.auto_finalize_at_time_up()

    assert receipt is not None and len(db.contracts) == 1 and len(db.lines) == 6
    persisted = {db.by_uuid[line["borrower_id"]]["key"]: line for line in db.lines}
    assert persisted["elara"]["approved_amount"] == Decimal(55)
    for key in ("mira", "rowan", "cassian", "lyra", "dorian"):
        assert persisted[key]["approved_amount"] == Decimal(0)
        assert persisted[key]["decision"] == "REJECTED"
        assert persisted[key]["compliance_assessment"] == "Insufficient evidence for a definitive conclusion"
    assert db.session["status"] == "finalized"


def test_time_up_gives_no_credit_for_decisions_the_team_never_made(authored):
    db, repo = _time_up_db(authored, [])
    repo.auto_finalize_at_time_up()
    _cid, compliance, scoring = db.private_evaluations[0]
    lines = {line["borrower_id"]: line for line in scoring["benchmark_evaluation"]["borrowers"]}
    # Even borrowers whose correct answer is 0 G (rejection) earn nothing when untouched.
    assert all(Decimal(line["accuracy_points_unrounded"]) == 0 for line in lines.values())
    assert {line["accuracy_rule"] for line in lines.values()} == {"no-decision-at-time-up"}
    assert not any(item["assessment_correct"] for item in compliance["borrowers"])


def test_time_up_is_idempotent_and_skips_teams_without_a_draft(authored):
    db, repo = _time_up_db(authored, decisions_for(authored, BENCHMARK))
    first = repo.auto_finalize_at_time_up()
    assert first is not None and len(db.contracts) == 1
    assert repo.auto_finalize_at_time_up() is None
    assert len(db.contracts) == 1

    empty = FakeDatabase(authored)
    empty.clock_state = "closed"
    empty.draft = None
    assert FinanceRepository(empty, AuthenticatedUser(id=uuid4(), email=None)).auto_finalize_at_time_up() is None
    assert empty.contracts == []


def test_time_up_over_the_treasury_seals_an_empty_portfolio(authored):
    over = {"elara": 110, "rowan": 120, "mira": 120, "cassian": 120}
    db, repo = _time_up_db(authored, decisions_for(authored, over))
    repo.auto_finalize_at_time_up()
    assert len(db.contracts) == 1
    assert all(line["approved_amount"] == 0 for line in db.lines)


def test_manual_finalize_after_time_up_is_refused(authored):
    db = FakeDatabase(authored, draft_decisions=decisions_for(authored, BENCHMARK))
    db.clock_state = "closed"
    repo = FinanceRepository(db, AuthenticatedUser(id=uuid4(), email=None))
    with pytest.raises(HTTPException) as exc:
        repo.finalize(Payload())
    assert exc.value.detail["code"] == "ROUND_EXPIRED"
    assert db.contracts == []
