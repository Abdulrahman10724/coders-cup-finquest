"""The single competition clock.

The admin panel runs one competition timer (start, pause, resume, extend, lock, close).
Every admin action writes the same started_at / paused_at / pause seconds / extension
seconds to all three rounds' runtime controls. This module turns those values into the
one official state, deadline and remaining time, and every consumer uses it: the admin
panel, the participant timer endpoint, round states, Round 1/2/3 write checks and the
time-up auto-submit. All of them therefore show and enforce exactly the same time.

The base duration is COMPETITION_TOTAL_MINUTES (default 120), the "Base Allocation"
the admin panel shows. Per-round schedule minutes no longer change the deadline.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from app.core.config import get_settings

# After time-up, a team's own automatic seal (answers kept on the laptop until the seal)
# is still accepted for this long; the server sweep waits until it has passed.
SUBMIT_GRACE_SECONDS = 60

# Every older query computed a deadline from this expression (per-round schedule
# minutes). They are rewritten to the single competition duration.
_LEGACY_MINUTES_SQL = "coalesce(sr.allocated_minutes, 120)"


def clock_minutes() -> int:
    return int(get_settings().competition_total_minutes)


def with_clock_minutes(sql: str) -> str:
    """Make a legacy deadline query use the single competition duration."""
    return sql.replace(_LEGACY_MINUTES_SQL, str(clock_minutes()))


@dataclass(frozen=True)
class CompetitionClock:
    state: str  # locked | open | paused | closed
    started_at: datetime | None
    paused_at: datetime | None
    accumulated_pause_seconds: int
    extension_seconds: int
    duration_minutes: int
    deadline: datetime | None
    remaining_seconds: int
    revision: int
    anchor: dict | None
    server_time: datetime

    @property
    def over_since(self) -> datetime | None:
        """When time ran out: the deadline, or the moment the admin closed the clock."""
        if not self.is_over:
            return None
        if self.deadline is not None and self.deadline <= self.server_time:
            return self.deadline
        updated = (self.anchor or {}).get("updated_at")
        return updated if isinstance(updated, datetime) else self.server_time

    @property
    def in_submit_grace(self) -> bool:
        since = self.over_since
        return since is not None and self.server_time < since + timedelta(seconds=SUBMIT_GRACE_SECONDS)

    @property
    def sweep_ready(self) -> bool:
        return self.is_over and not self.in_submit_grace

    @property
    def is_over(self) -> bool:
        """Time is up: the admin closed the clock, or a running clock reached its deadline."""
        return self.state == "closed"

    @property
    def accepts_work(self) -> bool:
        return self.state == "open" and self.remaining_seconds > 0

    @property
    def sweep_key(self) -> str | None:
        if not self.sweep_ready or self.started_at is None:
            return None
        return f"{self.started_at.isoformat()}|{self.deadline.isoformat() if self.deadline else '-'}"


def deadline_for(started_at, duration_minutes: int, accumulated: int, extension: int) -> datetime | None:
    if started_at is None:
        return None
    return started_at + timedelta(seconds=duration_minutes * 60 + int(accumulated or 0) + int(extension or 0))


def clock_from_rows(rows: list[dict], duration_minutes: int, now: datetime | None = None) -> CompetitionClock:
    now = now or datetime.now(timezone.utc)
    if not rows:
        return CompetitionClock("locked", None, None, 0, 0, duration_minutes, None, duration_minutes * 60, 1, None, now)
    open_row = next((r for r in rows if r["state"] == "open"), None)
    paused_row = next((r for r in rows if r["state"] == "paused"), None)
    locked_active = next((r for r in rows if r["state"] == "locked" and r.get("paused_at") is not None), None)
    started_any = next((r for r in rows if r.get("started_at") is not None), None)
    anchor = open_row or paused_row or locked_active or started_any or rows[0]
    if open_row:
        state = "open"
    elif paused_row:
        state = "paused"
    elif all(r["state"] == "closed" for r in rows):
        state = "closed"
    else:
        state = "locked"

    started_at = anchor.get("started_at")
    paused_at = anchor.get("paused_at")
    accumulated = int(anchor.get("accumulated_pause_seconds") or 0)
    extension = int(anchor.get("extension_seconds") or 0)
    deadline = deadline_for(started_at, duration_minutes, accumulated, extension)
    if started_at is None:
        remaining = duration_minutes * 60 + extension
    elif state in {"paused", "locked"} and paused_at is not None and deadline is not None:
        remaining = max(0, int((deadline - paused_at).total_seconds()))
    elif deadline is not None:
        remaining = max(0, int((deadline - now).total_seconds()))
        if state == "open" and remaining == 0:
            state = "closed"
    else:
        remaining = duration_minutes * 60
    revision = max(int(r.get("revision") or 1) for r in rows)
    return CompetitionClock(state, started_at, paused_at, accumulated, extension, duration_minutes,
                            deadline, remaining, revision, anchor, now)


CLOCK_ROWS_SQL = """select r.id as round_id, r.sequence, r.slug, r.title, r.status as round_status,
                           r.starts_at, r.ends_at,
                           c.state, c.revision, c.started_at, c.paused_at,
                           c.accumulated_pause_seconds, c.extension_seconds, c.updated_at
                    from public.rounds r
                    join public.round_runtime_controls c on c.round_id = r.id
                    order by r.sequence"""


def read_clock(connection, duration_minutes: int | None = None) -> CompetitionClock:
    rows = connection.execute(CLOCK_ROWS_SQL).fetchall()
    return clock_from_rows([dict(row) for row in rows], duration_minutes or clock_minutes())
