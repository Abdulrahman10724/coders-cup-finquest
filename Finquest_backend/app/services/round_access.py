"""Authoritative team round-order access decisions."""
from __future__ import annotations

from dataclasses import asdict, dataclass

import psycopg
from fastapi import Depends, HTTPException

from app.core.config import Settings, get_settings
from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user


ROUND_PATHS = {1: "/round-1", 2: "/round-2", 3: "/round-3"}


@dataclass(frozen=True)
class RoundAccessDecision:
    requested_round: int
    current_allowed_round: int
    can_access: bool
    progression_enforced: bool
    redirect_path: str

    def payload(self) -> dict:
        return asdict(self)


class RoundAccessService:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser, settings: Settings):
        self.connection = connection
        self.user = user
        self.settings = settings

    def _team_id(self):
        row = self.connection.execute(
            """select tm.team_id from public.team_members tm
               join public.teams t on t.id=tm.team_id
               where tm.user_id=%s and t.status='active'""",
            (self.user.id,),
        ).fetchone()
        if not row:
            raise HTTPException(403, "This account is not assigned to an active competition team.")
        return row["team_id"]

    def _completion(self, team_id) -> tuple[bool, bool]:
        if isinstance(self.connection, psycopg.Connection):
            try:
                from app.repositories.competition import CompetitionRepository
                CompetitionRepository(self.connection, self.user)._auto_finalize_expired_round1(team_id)
            except Exception:
                pass

        round_one = self.connection.execute(
            """select count(*)::int challenge_count,
                      count(*) filter (where exists(
                        select 1 from public.submissions s
                        where s.team_id=%s and s.challenge_id=c.id
                          and s.status='submitted'
                      ))::int completed_count
               from public.challenges c join public.rounds r on r.id=c.round_id
               where r.sequence=1 and c.published_at<=now()""",
            (team_id,),
        ).fetchone()
        round_one_complete = bool(
            round_one
            and round_one["challenge_count"] > 0
            and round_one["completed_count"] == round_one["challenge_count"]
        )
        if not round_one_complete and isinstance(self.connection, psycopg.Connection):
            try:
                from app.repositories.competition import is_round1_closed_cached
                if is_round1_closed_cached():
                    round_one_complete = True
                else:
                    r1_state = self.connection.execute(
                        """select r.status as round_status,
                                  coalesce(rc.state, case when r.status='open' then 'open' else r.status end) as runtime_state,
                                  case when rc.started_at is null or rc.state in ('locked', 'paused', 'scheduled') then null
                                       else coalesce(
                                         rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                                           + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0)),
                                         r.ends_at
                                       ) end as effective_deadline,
                                  r.ends_at
                           from public.rounds r
                           left join public.round_runtime_controls rc on rc.round_id=r.id
                           left join public.competition_schedules s on s.status='published'
                           left join public.competition_schedule_rounds sr on sr.schedule_id=s.id and sr.round_id=r.id
                           where r.sequence=1
                           limit 1"""
                    ).fetchone()
                    if r1_state:
                        eff = r1_state.get("effective_deadline") or r1_state.get("ends_at")
                        from datetime import datetime, timezone
                        if (
                            r1_state.get("round_status") == "closed"
                            or r1_state.get("runtime_state") == "closed"
                            or (eff is not None and r1_state.get("runtime_state") not in {"paused", "locked", "scheduled"} and eff <= datetime.now(timezone.utc))
                        ):
                            round_one_complete = True
            except Exception:
                pass
        round_two = self.connection.execute(
            "select exists(select 1 from public.loan_contracts where team_id=%s) as complete",
            (team_id,),
        ).fetchone()
        return round_one_complete, bool(round_two and round_two["complete"])

    def decision(self, requested_round: int, *, also_after: bool = False) -> RoundAccessDecision:
        """A team plays exactly one round at a time: its current round.

        Earlier rounds are sealed once completed and later rounds stay locked until the
        current one is completed. ``also_after`` is only for read-only data a later round
        consumes from this one (the Round 2 handoff, released Round 2 results).
        ROUND_ACCESS_TEST_MODE no longer opens rounds out of order.
        """
        if requested_round not in ROUND_PATHS:
            raise HTTPException(422, "Round sequence must be 1, 2, or 3.")
        team_id = self._team_id()
        round_one_complete, round_two_complete = self._completion(team_id)
        current = 1 if not round_one_complete else 2 if not round_two_complete else 3
        can_access = requested_round == current or (also_after and requested_round < current)
        return RoundAccessDecision(
            requested_round=requested_round,
            current_allowed_round=current,
            can_access=can_access,
            progression_enforced=True,
            redirect_path=ROUND_PATHS[current],
        )

    def require(self, requested_round: int, *, also_after: bool = False) -> RoundAccessDecision:
        decision = self.decision(requested_round, also_after=also_after)
        if not decision.can_access:
            sealed = requested_round < decision.current_allowed_round
            raise HTTPException(
                403,
                {
                    "code": "ROUND_SEQUENCE_LOCKED",
                    "message": (
                        "This round is completed and sealed. Continue in your current round."
                        if sealed else "Complete your current round before opening this round."
                    ),
                    **decision.payload(),
                },
            )
        return decision


def round_access_dependency(requested_round: int, *, also_after: bool = False):
    def dependency(
        user: AuthenticatedUser = Depends(get_current_user),
        connection: psycopg.Connection = Depends(get_database),
        settings: Settings = Depends(get_settings),
    ) -> RoundAccessDecision:
        return RoundAccessService(connection, user, settings).require(requested_round, also_after=also_after)

    return dependency
