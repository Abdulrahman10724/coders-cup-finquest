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
    # Round 3 sealed (final treasury statement, or the time-up auto-submit).
    round3_complete: bool = False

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
        # Progression comes only from this team's own records. When the competition clock
        # runs out, the time-up sweep submits every team's saved Round 1 work, which then
        # counts here. A team that never started Round 1 (for example one created later)
        # is still in Round 1: the global deadline alone never pushes a team forward.
        round_two = self.connection.execute(
            "select exists(select 1 from public.loan_contracts where team_id=%s) as complete",
            (team_id,),
        ).fetchone()
        return round_one_complete, bool(round_two and round_two["complete"])

    def _round_three_complete(self, team_id) -> bool:
        row = self.connection.execute(
            """select exists(select 1 from public.round3_asset_liquidation_evaluations
                             where team_id=%s and is_complete) as complete""",
            (team_id,),
        ).fetchone()
        return bool(row and row["complete"])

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
            round3_complete=current == 3 and self._round_three_complete(team_id),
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
