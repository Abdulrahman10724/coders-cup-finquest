"""The single competition clock, time-up routing and fresh-team progression."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

import pytest

from app.services import time_up
from app.services.competition_clock import clock_from_rows, with_clock_minutes

NOW = datetime(2026, 11, 20, 10, 0, tzinfo=timezone.utc)


def rows(state, *, started=None, paused=None, pause=0, ext=0):
    return [{"round_id": f"r{seq}", "sequence": seq, "slug": f"r{seq}", "title": f"Round {seq}", "state": state,
             "revision": 3, "started_at": started, "paused_at": paused,
             "accumulated_pause_seconds": pause, "extension_seconds": ext} for seq in (1, 2, 3)]


def test_running_clock_has_one_deadline_for_every_round():
    clock = clock_from_rows(rows("open", started=NOW - timedelta(minutes=30)), 120, NOW)
    assert clock.state == "open" and clock.accepts_work
    assert clock.deadline == NOW + timedelta(minutes=90)
    assert clock.remaining_seconds == 90 * 60


def test_extension_and_pauses_move_the_deadline():
    clock = clock_from_rows(rows("open", started=NOW - timedelta(minutes=30), pause=300, ext=600), 120, NOW)
    assert clock.remaining_seconds == (90 + 5 + 10) * 60


def test_paused_clock_freezes_remaining_time():
    clock = clock_from_rows(rows("paused", started=NOW - timedelta(minutes=30), paused=NOW - timedelta(minutes=10)), 120, NOW)
    assert clock.state == "paused" and not clock.accepts_work and not clock.is_over
    assert clock.remaining_seconds == 100 * 60


def test_running_clock_past_its_deadline_is_time_up():
    clock = clock_from_rows(rows("open", started=NOW - timedelta(minutes=121)), 120, NOW)
    assert clock.state == "closed" and clock.is_over and clock.remaining_seconds == 0
    assert clock.sweep_key is not None


def test_admin_close_is_time_up_and_not_started_is_not():
    assert clock_from_rows(rows("closed", started=NOW - timedelta(minutes=5)), 120, NOW).is_over
    locked = clock_from_rows(rows("locked"), 120, NOW)
    assert not locked.is_over and locked.remaining_seconds == 120 * 60 and locked.sweep_key is None


def test_legacy_per_round_minutes_are_replaced_by_the_single_duration(monkeypatch):
    monkeypatch.setattr("app.services.competition_clock.clock_minutes", lambda: 120)
    sql = "make_interval(mins=>coalesce(sr.allocated_minutes, 120))"
    assert with_clock_minutes(sql) == "make_interval(mins=>120)"


@pytest.mark.parametrize(("r1_done", "contract", "expected"), [
    (False, False, "round1"),
    (True, False, "round2"),
    (True, True, "round3"),
])
def test_time_up_submits_only_the_round_each_team_is_in(monkeypatch, r1_done, contract, expected):
    calls = []
    monkeypatch.setattr(time_up, "_round_one_complete", lambda c, t: r1_done)
    monkeypatch.setattr(time_up, "_has_contract", lambda c, t: contract)

    class Competition:
        def __init__(self, *a): pass
        def _auto_finalize_expired_round1(self, team_id): calls.append("round1")

    class Finance:
        def __init__(self, *a): pass
        def auto_finalize_at_time_up(self): calls.append("round2"); return {"id": 1}

    class Scoring:
        def __init__(self, *a): pass
        def refresh_and_persist(self, team_id): calls.append("round3-score")

    class Connection:
        def execute(self, sql, params=()):
            calls.append("round3")
            return SimpleNamespace(fetchall=lambda: [{"id": 1}])

    monkeypatch.setattr("app.repositories.competition.CompetitionRepository", Competition)
    monkeypatch.setattr("app.repositories.finance.FinanceRepository", Finance)
    monkeypatch.setattr("app.repositories.round3_scoring.Round3ScoringRepository", Scoring)
    time_up.submit_team(Connection(), uuid4(), uuid4())
    assert calls[0] == expected


def test_sweep_starts_once_per_deadline(monkeypatch):
    started = []

    class FakeThread:
        def __init__(self, target, args, daemon, name): self.args = args
        def start(self): started.append(self.args[1])

    monkeypatch.setattr(time_up.threading, "Thread", FakeThread)
    monkeypatch.setattr(time_up, "_done", set())
    monkeypatch.setattr(time_up, "_running", set())
    settings = SimpleNamespace(database_url="postgres://example")
    over = clock_from_rows(rows("open", started=NOW - timedelta(minutes=121)), 120, NOW)
    assert time_up.trigger_if_time_up(over, settings) is True
    assert time_up.trigger_if_time_up(over, settings) is False  # already running
    extended = clock_from_rows(rows("open", started=NOW - timedelta(minutes=121), ext=60), 120, NOW + timedelta(minutes=2))
    assert time_up.trigger_if_time_up(extended, settings) is True  # a new deadline, a new sweep
    running = clock_from_rows(rows("open", started=NOW), 120, NOW)
    assert time_up.trigger_if_time_up(running, settings) is False
    assert len(started) == 2


def test_teams_own_seal_gets_a_short_window_and_the_sweep_waits_for_it():
    started = NOW - timedelta(minutes=120, seconds=30)  # time ran out 30 s ago
    clock = clock_from_rows(rows("open", started=started), 120, NOW)
    assert clock.is_over and clock.in_submit_grace and not clock.sweep_ready
    assert clock.sweep_key is None
    later = clock_from_rows(rows("open", started=started), 120, NOW + timedelta(seconds=31))
    assert later.is_over and not later.in_submit_grace and later.sweep_ready


def test_admin_close_starts_the_window_at_the_moment_of_closing():
    closed_rows = rows("closed", started=NOW - timedelta(minutes=10))
    for row in closed_rows:
        row["updated_at"] = NOW - timedelta(seconds=20)
    clock = clock_from_rows(closed_rows, 120, NOW)
    assert clock.is_over and clock.in_submit_grace and not clock.sweep_ready
    assert clock_from_rows(closed_rows, 120, NOW + timedelta(seconds=41)).sweep_ready
