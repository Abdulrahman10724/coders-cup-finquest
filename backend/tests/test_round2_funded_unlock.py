"""Funded-borrower unlock rules for Round 2 → Round 3 bridge sync."""

from __future__ import annotations

from decimal import Decimal
from uuid import UUID, uuid4

import pytest

from app.round3.borrowers.catalog import BORROWERS, BORROWERS_BY_ID
from app.round3.borrowers.memory import MemoryDatabase, MemoryStore
from app.round3.borrowers.round2_bridge import (
    ROUND2_KEY_TO_ROUND3_ID,
    is_positively_funded_line,
    load_funded_loans_from_contract,
    sync_team_round2_loans,
)
from app.round3.borrowers.service import BorrowerService


TEAM_A = UUID("10000000-0000-4000-8000-0000000000aa")
TEAM_B = UUID("10000000-0000-4000-8000-0000000000bb")
CONTRACT = uuid4()


class _Result:
    def __init__(self, rows):
        self._rows = list(rows)

    def fetchone(self):
        return self._rows[0] if self._rows else None

    def fetchall(self):
        return list(self._rows)


class FakeBridgeConnection:
    """Minimal connection stand-in for sync_team_round2_loans SQL traffic."""

    def __init__(self, *, contract_id=None, lines=None, assignments=None, sessions=None):
        self.contract_id = contract_id
        self.lines = list(lines or [])
        self.assignments = {(TEAM_A, borrower_id) for borrower_id in (assignments or [])}
        self.sessions = {(TEAM_A, borrower_id) for borrower_id in (sessions or [])}
        self.overrides: dict[tuple[UUID, str], dict] = {}

    def execute(self, sql, params=None):
        text = " ".join(str(sql).lower().split())
        params = params or ()

        if "from public.loan_contracts" in text and "order by finalized_at" in text:
            if self.contract_id is None:
                return _Result([])
            return _Result([{"id": self.contract_id}])

        if "from public.loan_contract_lines" in text:
            return _Result(self.lines)

        if "pg_advisory_xact_lock" in text:
            return _Result([])

        if "insert into public.round3_team_loan_overrides" in text:
            team_id, borrower_ids, outstandings, disbursed = params[:4]
            for borrower_id, outstanding, amount in zip(borrower_ids, outstandings, disbursed):
                self.overrides[(team_id, borrower_id)] = {
                    "outstanding_balance": outstanding,
                    "original_disbursed_amount": amount,
                    "source": "round2_import",
                }
            return _Result([])

        if "insert into public.round3_borrower_assignments" in text:
            for borrower_id in params[1]:
                self.assignments.add((params[0], borrower_id))
            return _Result([])

        if "from public.round3_borrower_sessions" in text:
            key = (params[0], params[1])
            return _Result([{"ok": 1}] if key in self.sessions else [])

        if "delete from public.round3_borrower_assignments" in text:
            for borrower_id in params[1]:
                self.assignments.discard((params[0], borrower_id))
            return _Result([])

        if "delete from public.round3_team_loan_overrides" in text:
            for borrower_id in params[1]:
                self.overrides.pop((params[0], borrower_id), None)
            return _Result([])

        raise AssertionError(f"Unexpected SQL in FakeBridgeConnection: {text}")


def _line(key: str, approved: str, decision: str = "APPROVED", repayment: str | None = None):
    return {
        "borrower_key": key,
        "approved_amount": Decimal(approved),
        "decision": decision,
        "annual_interest_rate": Decimal("0.12"),
        "duration_months": 12,
        "authoritative_calculations": {
            "total_repayment": repayment or approved,
            "monthly_instalment": "1",
            "total_interest": "0",
        },
    }


def test_positive_funding_predicate():
    assert is_positively_funded_line("APPROVED", "500") is True
    assert is_positively_funded_line("approved", Decimal("0.0001")) is True
    assert is_positively_funded_line("APPROVED", "0") is False
    assert is_positively_funded_line("REJECTED", "1000") is False
    assert is_positively_funded_line("REJECTED", "0") is False
    assert is_positively_funded_line(None, "100") is False


def test_six_funded_borrowers_sync_all_six():
    lines = [
        _line("elara", "80"),
        _line("rowan", "70"),
        _line("mira", "60"),
        _line("cassian", "100"),
        _line("lyra", "90"),
        _line("dorian", "50"),
    ]
    conn = FakeBridgeConnection(contract_id=CONTRACT, lines=lines, assignments=[])
    result = sync_team_round2_loans(conn, TEAM_A)
    assert result["synced"] is True
    assert set(result["funded"]) == set(ROUND2_KEY_TO_ROUND3_ID.values())
    assert result["locked"] == []
    assert {borrower_id for _, borrower_id in conn.assignments} == set(result["funded"])


def test_three_funded_three_zero_shows_exactly_three():
    lines = [
        _line("elara", "55"),
        _line("rowan", "0", "REJECTED"),
        _line("mira", "40"),
        _line("cassian", "0", "REJECTED"),
        _line("lyra", "70"),
        _line("dorian", "0", "REJECTED"),
    ]
    seeded = list(ROUND2_KEY_TO_ROUND3_ID.values())
    conn = FakeBridgeConnection(contract_id=CONTRACT, lines=lines, assignments=seeded)
    result = sync_team_round2_loans(conn, TEAM_A)
    assert set(result["funded"]) == {"elara-vance", "mira-selwyn", "lyra-pendelton"}
    assert set(result["locked"]) == {"rowan-thorne", "cassian-vane", "dorian-blackwood"}
    assert {borrower_id for _, borrower_id in conn.assignments} == set(result["funded"])


def test_one_funded_five_rejected_or_zero():
    lines = [
        _line("elara", "0", "REJECTED"),
        _line("rowan", "45"),
        _line("mira", "0", "APPROVED"),
        _line("cassian", "0", "REJECTED"),
        _line("lyra", "0", "REJECTED"),
        _line("dorian", "0", "REJECTED"),
    ]
    conn = FakeBridgeConnection(
        contract_id=CONTRACT,
        lines=lines,
        assignments=list(ROUND2_KEY_TO_ROUND3_ID.values()),
        sessions=["mira-selwyn", "cassian-vane"],  # leftover sessions must not keep unlock
    )
    result = sync_team_round2_loans(conn, TEAM_A)
    assert result["funded"] == ["rowan-thorne"]
    assert {borrower_id for _, borrower_id in conn.assignments} == {"rowan-thorne"}
    # History rows are not deleted by sync.
    assert (TEAM_A, "mira-selwyn") in conn.sessions
    assert (TEAM_A, "cassian-vane") in conn.sessions


def test_all_zero_allocations_empty_desk():
    lines = [_line(key, "0", "REJECTED") for key in ROUND2_KEY_TO_ROUND3_ID]
    conn = FakeBridgeConnection(
        contract_id=CONTRACT,
        lines=lines,
        assignments=list(ROUND2_KEY_TO_ROUND3_ID.values()),
    )
    result = sync_team_round2_loans(conn, TEAM_A)
    assert result["funded"] == []
    assert conn.assignments == set()


def test_newer_contract_revokes_previously_funded_borrower():
    # First sync: elara + rowan funded
    first_lines = [_line("elara", "60"), _line("rowan", "30")] + [
        _line(key, "0", "REJECTED") for key in ("mira", "cassian", "lyra", "dorian")
    ]
    conn = FakeBridgeConnection(contract_id=CONTRACT, lines=first_lines, assignments=[])
    sync_team_round2_loans(conn, TEAM_A)
    assert {b for _, b in conn.assignments} == {"elara-vance", "rowan-thorne"}

    # Newer contract unfunds rowan
    conn.lines = [_line("elara", "60")] + [
        _line(key, "0", "REJECTED") for key in ("rowan", "mira", "cassian", "lyra", "dorian")
    ]
    conn.sessions.add((TEAM_A, "rowan-thorne"))
    result = sync_team_round2_loans(conn, TEAM_A)
    assert result["funded"] == ["elara-vance"]
    assert {b for _, b in conn.assignments} == {"elara-vance"}
    assert (TEAM_A, "rowan-thorne") in conn.sessions


def test_missing_contract_revokes_seed_assignments_does_not_unlock_all():
    conn = FakeBridgeConnection(
        contract_id=None,
        lines=[],
        assignments=list(ROUND2_KEY_TO_ROUND3_ID.values()),
    )
    result = sync_team_round2_loans(conn, TEAM_A)
    assert result["synced"] is False
    assert result["reason"] == "no_contract"
    assert result["funded"] == []
    assert conn.assignments == set()


def test_load_funded_loans_ignores_rejected_even_with_positive_amount():
    conn = FakeBridgeConnection(
        contract_id=CONTRACT,
        lines=[_line("elara", "500", "REJECTED"), _line("rowan", "200", "APPROVED")],
    )
    funded = load_funded_loans_from_contract(conn, TEAM_A)
    assert [row.borrower_id for row in funded] == ["rowan-thorne"]


def test_team_isolation_and_unfunded_api_denied():
    database = MemoryDatabase()
    database.assign(TEAM_A, "elara-vance")
    database.assign(TEAM_B, "rowan-thorne")
    team_a = BorrowerService(MemoryStore(database, TEAM_A))
    team_b = BorrowerService(MemoryStore(database, TEAM_B))

    assert [card["borrower_id"] for card in team_a.inbox()["borrowers"]] == ["elara-vance"]
    assert [card["borrower_id"] for card in team_b.inbox()["borrowers"]] == ["rowan-thorne"]

    with pytest.raises(Exception) as denied:
        team_a.profile("rowan-thorne")
    assert getattr(denied.value, "status_code", None) in {403, 404} or "not assigned" in str(denied.value)

    with pytest.raises(Exception) as unfunded:
        team_a.open_conversation("mira-selwyn")
    assert "not assigned" in str(unfunded.value)


def test_refresh_inbox_does_not_restore_unfunded_without_assignment():
    database = MemoryDatabase()
    # Simulate a prior funded state that was later revoked at the assignment layer.
    for borrower in BORROWERS:
        database.assign(TEAM_A, borrower.borrower_id)
    service = BorrowerService(MemoryStore(database, TEAM_A))
    assert service.inbox()["assigned_count"] == 6

    # Drop unfunded unlocks the way sync would.
    for borrower_id in list(BORROWERS_BY_ID):
        if borrower_id != "cassian-vane":
            database.assignments.discard((TEAM_A, borrower_id))

    refreshed = service.inbox()
    assert [card["borrower_id"] for card in refreshed["borrowers"]] == ["cassian-vane"]
    assert refreshed["assigned_count"] == 1
