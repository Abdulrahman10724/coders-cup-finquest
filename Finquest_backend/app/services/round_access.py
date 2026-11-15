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
        round_two = self.connection.execute(
            "select exists(select 1 from public.loan_contracts where team_id=%s) as complete",
            (team_id,),
        ).fetchone()
        return round_one_complete, bool(round_two and round_two["complete"])

    def decision(self, requested_round: int) -> RoundAccessDecision:
        if requested_round not in ROUND_PATHS:
            raise HTTPException(422, "Round sequence must be 1, 2, or 3.")
        team_id = self._team_id()
        round_one_complete, round_two_complete = self._completion(team_id)
        current = 1 if not round_one_complete else 2 if not round_two_complete else 3
        progression_enforced = not self.settings.round_access_test_mode
        can_access = not progression_enforced or requested_round <= current
        return RoundAccessDecision(
            requested_round=requested_round,
            current_allowed_round=current,
            can_access=can_access,
            progression_enforced=progression_enforced,
            redirect_path=ROUND_PATHS[current],
        )

    def require(self, requested_round: int) -> RoundAccessDecision:
        decision = self.decision(requested_round)
        if not decision.can_access:
            raise HTTPException(
                403,
                {
                    "code": "ROUND_SEQUENCE_LOCKED",
                    "message": "Complete the previous round before opening this round.",
                    **decision.payload(),
                },
            )
        return decision


def round_access_dependency(requested_round: int):
    def dependency(
        user: AuthenticatedUser = Depends(get_current_user),
        connection: psycopg.Connection = Depends(get_database),
        settings: Settings = Depends(get_settings),
    ) -> RoundAccessDecision:
        return RoundAccessService(connection, user, settings).require(requested_round)

    return dependency
