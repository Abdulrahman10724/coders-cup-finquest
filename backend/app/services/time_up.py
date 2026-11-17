"""Time-up auto-submit: when the competition clock runs out, submit every team's current round.

Teams' laptops may be closed or asleep at the deadline, so this runs on the server. Any
participant timer poll or admin timer poll after the deadline starts it in the
background, on its own database connection; the polling request is not slowed down.

For each active team, only the round the team is in:

* Round 1 - the saved draft is submitted (the existing deadline auto-finalize).
* Round 2 - the Credit Council contract is sealed: decisions the team completed are kept
  as made, every other borrower is recorded as not funded, with no credit.
* Round 3 - the asset desk is closed with the assets already sold and the Round 3
  score is refreshed. Borrower negotiations stop (their endpoints refuse after time-up).

A team with nothing saved in its round has nothing to submit and stays where it is.
Each team runs in its own savepoint, so one failure never blocks the others. Everything
is idempotent: re-running the sweep changes nothing. A Postgres advisory lock lets only
one server process sweep at a time, and a sweep runs once per deadline (an extension
after time-up starts a new one when the new deadline passes).

On serverless hosts (Vercel) a function instance may be frozen as soon as its response
is sent, so a background thread is not guaranteed to finish there. In that case the
sweep runs inline in the polling request that notices time-up instead.
"""
from __future__ import annotations

import logging
import threading
from uuid import UUID

import psycopg

from app.core.config import SERVERLESS, Settings
from app.core.security import AuthenticatedUser
from app.services.competition_clock import CompetitionClock, read_clock

logger = logging.getLogger(__name__)

_lock = threading.Lock()
_done: set[str] = set()
_running: set[str] = set()

TEAMS_SQL = """select t.id as team_id, t.name as team_name,
                      (select tm.user_id from public.team_members tm
                        where tm.team_id = t.id order by tm.created_at, tm.user_id limit 1) as user_id
               from public.teams t
               where t.status = 'active'
               order by t.id"""


def _round_one_complete(connection, team_id: UUID) -> bool:
    row = connection.execute(
        """select count(*)::int total,
                  count(*) filter (where exists(select 1 from public.submissions s
                                                where s.team_id=%s and s.challenge_id=c.id
                                                  and s.status='submitted'))::int done
           from public.challenges c join public.rounds r on r.id=c.round_id
           where r.sequence=1 and c.published_at<=now()""",
        (team_id,),
    ).fetchone()
    return bool(row and row["total"] > 0 and row["done"] == row["total"])


def _has_contract(connection, team_id: UUID) -> bool:
    return bool(connection.execute(
        "select 1 from public.loan_contracts where team_id=%s limit 1", (team_id,),
    ).fetchone())


def submit_team(connection, team_id: UUID, user_id: UUID) -> str:
    """Submit one team's current round. Returns what happened, for the log and tests."""
    from app.repositories.competition import CompetitionRepository
    from app.repositories.finance import FinanceRepository

    user = AuthenticatedUser(id=user_id, email=None)
    if not _round_one_complete(connection, team_id):
        CompetitionRepository(connection, user)._auto_finalize_expired_round1(team_id)
        return "round1-submitted" if _round_one_complete(connection, team_id) else "round1-nothing-saved"
    if not _has_contract(connection, team_id):
        try:
            sealed = FinanceRepository(connection, user).auto_finalize_at_time_up()
        except Exception as exc:  # content missing, scenario not published, ...
            if getattr(exc, "status_code", None) in {403, 404}:
                return "round2-not-available"
            raise
        return "round2-sealed" if sealed else "round2-nothing-saved"
    closed = connection.execute(
        """update public.round3_asset_liquidation_evaluations
              set is_complete = true, completed_at = coalesce(completed_at, now()), updated_at = now()
            where team_id = %s and is_complete = false
            returning id""",
        (team_id,),
    ).fetchall()
    try:
        from app.repositories.round3_scoring import Round3ScoringRepository

        Round3ScoringRepository(connection, user).refresh_and_persist(team_id)
    except Exception:
        logger.exception("Round 3 score refresh at time-up failed", extra={"team_id": str(team_id)})
    return "round3-closed" if closed else "round3-nothing-to-close"


def sweep(connection: psycopg.Connection, clock: CompetitionClock | None = None) -> dict[str, str] | None:
    """Submit every team's current round if time is up. None when another process holds the lock."""
    clock = clock or read_clock(connection)
    if not clock.sweep_ready:  # not over yet, or teams' own automatic seals are still arriving
        return {}
    locked = connection.execute(
        "select pg_try_advisory_xact_lock(hashtextextended('finquest-time-up-sweep', 0)) as ok"
    ).fetchone()
    if not locked or not locked["ok"]:
        return None
    outcomes: dict[str, str] = {}
    for team in connection.execute(TEAMS_SQL).fetchall():
        if team["user_id"] is None:
            continue
        try:
            with connection.transaction():
                outcomes[str(team["team_id"])] = submit_team(connection, team["team_id"], team["user_id"])
        except Exception:
            logger.exception("Time-up auto-submit failed for a team", extra={"team_id": str(team["team_id"])})
            outcomes[str(team["team_id"])] = "failed"
    logger.info("Time-up auto-submit finished", extra={"teams": len(outcomes)})
    return outcomes


def _run_in_background(settings: Settings, key: str) -> None:
    from app.core.database import get_database

    opened = get_database(settings)
    try:
        connection = next(opened)
        result = sweep(connection)
        if result is not None and "failed" not in result.values():
            with _lock:
                _done.add(key)
        try:
            next(opened)  # commit
        except StopIteration:
            pass
    except Exception:
        logger.exception("Time-up auto-submit sweep failed")
        opened.close()
    finally:
        with _lock:
            _running.discard(key)


def trigger_if_time_up(clock: CompetitionClock, settings: Settings) -> bool:
    """Start the sweep once per deadline, in the background. Returns True when started."""
    key = clock.sweep_key
    if key is None or not settings.database_url:
        return False
    with _lock:
        if key in _done or key in _running:
            return False
        _running.add(key)
    if SERVERLESS:
        _run_in_background(settings, key)
    else:
        threading.Thread(target=_run_in_background, args=(settings, key), daemon=True, name="finquest-time-up").start()
    return True
