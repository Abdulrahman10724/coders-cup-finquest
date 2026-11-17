from collections import OrderedDict
from datetime import datetime, timedelta, timezone
import logging
import os
import threading
import time
from uuid import UUID, uuid5, NAMESPACE_DNS

import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.services.competition_clock import clock_minutes, with_clock_minutes

logger = logging.getLogger(__name__)

_timers_cache_lock = threading.Lock()
_timers_cache_payload: dict | None = None
_timers_cache_expires_at: float = 0.0

_rounds_meta_lock = threading.Lock()
_rounds_meta_payload: list[dict] | None = None
_rounds_meta_expires_at: float = 0.0

_story_meta_lock = threading.Lock()
_story_meta_payload: list[dict] | None = None
_story_meta_expires_at: float = 0.0

_participant_cache_lock = threading.Lock()
_participant_cache: OrderedDict[UUID, tuple[dict, float]] = OrderedDict()
_PARTICIPANT_CACHE_MAX = 4096
_PARTICIPANT_CACHE_TTL = 30.0


def invalidate_timers_cache() -> None:
    global _timers_cache_payload, _timers_cache_expires_at
    global _rounds_meta_payload, _rounds_meta_expires_at
    global _story_meta_payload, _story_meta_expires_at
    with _timers_cache_lock:
        _timers_cache_payload = None
        _timers_cache_expires_at = 0.0
    with _rounds_meta_lock:
        _rounds_meta_payload = None
        _rounds_meta_expires_at = 0.0
    with _story_meta_lock:
        _story_meta_payload = None
        _story_meta_expires_at = 0.0


def _is_round1_active_not_expired_cached() -> bool:
    """Fast non-blocking check returning True only when cached Round 1 is open and not expired."""
    now_mono = time.monotonic()
    with _timers_cache_lock:
        payload = _timers_cache_payload
        expires = _timers_cache_expires_at
    if not payload or now_mono >= expires + 15.0:
        return False
    rounds = payload.get("rounds") or []
    r1 = next((r for r in rounds if r.get("sequence") == 1), None)
    if not r1 or r1.get("state") != "open":
        return False
    eff = r1.get("effective_deadline")
    if isinstance(eff, datetime):
        return eff > datetime.now(timezone.utc)
    rem = r1.get("remaining_seconds")
    return isinstance(rem, (int, float)) and rem > 0


def is_round1_closed_cached() -> bool:
    """Fast non-blocking check using the 1-second official timer snapshot if available."""
    now_mono = time.monotonic()
    with _timers_cache_lock:
        payload = _timers_cache_payload
        expires = _timers_cache_expires_at
    if not payload or now_mono >= expires + 15.0:
        return False
    rounds = payload.get("rounds") or []
    r1 = next((r for r in rounds if r.get("sequence") == 1), None)
    if not r1:
        return False
    if r1.get("state") in {"closed", "locked"}:
        return True
    eff = r1.get("effective_deadline")
    if isinstance(eff, datetime) and eff <= datetime.now(timezone.utc):
        return True
    rem = r1.get("remaining_seconds")
    if isinstance(rem, (int, float)) and rem <= 0 and r1.get("state") == "open":
        return True
    return False


def _round_state(row: dict, completed: bool = False) -> str:
    now = datetime.now(timezone.utc)
    if completed:
        return "completed"
    runtime_state = row.get("runtime_state")
    if row["status"] == "closed" or runtime_state == "closed":
        return "closed"
    if runtime_state == "paused":
        return "active"
    if runtime_state in {"locked", "scheduled"} or row["status"] == "locked":
        return "upcoming" if (row.get("starts_at") and row["starts_at"] > now) else "locked"
    effective_end = row.get("effective_deadline") or row.get("ends_at")
    if effective_end and effective_end <= now:
        return "closed"
    if row["status"] == "open" and (not row["starts_at"] or row["starts_at"] <= now):
        return "active"
    if row["starts_at"] and row["starts_at"] > now:
        return "upcoming"
    return "locked"


class CompetitionRepository:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser):
        self.connection = connection
        self.user = user
        self._participant: dict | None = None

    def _use_process_cache(self) -> bool:
        return (
            os.environ.get("APP_ENV") != "test"
            and isinstance(self.connection, psycopg.Connection)
        )

    def participant(self) -> dict:
        if self._participant is not None:
            return self._participant
        use_cache = self._use_process_cache()
        if use_cache:
            now = time.monotonic()
            with _participant_cache_lock:
                cached = _participant_cache.get(self.user.id)
                if cached is not None:
                    row_cached, expires_at = cached
                    if now < expires_at:
                        _participant_cache.move_to_end(self.user.id)
                        self._participant = dict(row_cached)
                        return self._participant
                    _participant_cache.pop(self.user.id, None)

        row = self.connection.execute(
            """select tm.team_id, tm.role, t.name as team_name, t.status as team_status,
                      coalesce(p.display_name, split_part(%s, '@', 1), 'Investigator') as display_name,
                      p.intro_completed_at
               from public.team_members tm join public.teams t on t.id=tm.team_id
               left join public.profiles p on p.user_id=tm.user_id
               where tm.user_id=%s and t.status='active'""",
            (self.user.email or "Investigator", self.user.id),
        ).fetchone()
        if not row:
            raise HTTPException(403, "This account is not assigned to an active competition team.")
        self._participant = row
        if use_cache:
            with _participant_cache_lock:
                _participant_cache[self.user.id] = (dict(row), time.monotonic() + _PARTICIPANT_CACHE_TTL)
                _participant_cache.move_to_end(self.user.id)
                while len(_participant_cache) > _PARTICIPANT_CACHE_MAX:
                    _participant_cache.popitem(last=False)
        return row

    def me(self) -> dict:
        participant = self.participant()
        members = self.connection.execute(
            """select tm.user_id, tm.role,
                      coalesce(p.display_name, 'Investigator') as display_name
               from public.team_members tm left join public.profiles p on p.user_id=tm.user_id
               where tm.team_id=%s order by tm.role desc, display_name""",
            (participant["team_id"],),
        ).fetchall()
        return {
            "profile": {"user_id": self.user.id, "email": self.user.email,
                        "display_name": participant["display_name"],
                        "intro_completed_at": participant["intro_completed_at"]},
            "team": {"id": participant["team_id"], "name": participant["team_name"],
                     "status": participant["team_status"], "role": participant["role"],
                     "members": members},
            "server_time": datetime.now(timezone.utc),
        }

    def complete_intro(self) -> dict:
        participant = self.participant()
        res = self.connection.execute(
            """insert into public.profiles(user_id,display_name,intro_completed_at)
               values(%s,%s,now()) on conflict(user_id) do update set
                 intro_completed_at=coalesce(profiles.intro_completed_at,excluded.intro_completed_at),
                 updated_at=now()
               returning intro_completed_at""",
            (self.user.id, participant["display_name"]),
        ).fetchone()
        with _participant_cache_lock:
            _participant_cache.pop(self.user.id, None)
        return res

    def _auto_finalize_expired_round1(self, team_id: UUID) -> None:
        """If Round 1 deadline has passed and team has an unfinalized Round 1 draft, auto-submit it."""
        if not isinstance(self.connection, psycopg.Connection):
            return
        try:
            r1 = self.connection.execute(
                with_clock_minutes("""select c.id challenge_id, c.title challenge_title, r.id round_id, r.status round_status,
                          r.ends_at, coalesce(rc.state, case when r.status='open' then 'open' else r.status end) runtime_state,
                          case when rc.started_at is null or rc.state in ('locked', 'paused', 'scheduled') then null
                               else coalesce(
                                 rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                                   + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0)),
                                 r.ends_at
                               ) end effective_deadline
                   from public.challenges c
                   join public.rounds r on r.id=c.round_id
                   left join public.round_runtime_controls rc on rc.round_id=r.id
                   left join public.competition_schedules s on s.status='published'
                   left join public.competition_schedule_rounds sr on sr.schedule_id=s.id and sr.round_id=r.id
                   where r.sequence=1 and c.published_at<=now()
                   order by c.created_at limit 1""")
            ).fetchone()
            if not r1:
                return
            if r1.get("runtime_state") in {"paused", "locked", "scheduled"}:
                return
            now = datetime.now(timezone.utc)
            eff = r1.get("effective_deadline") or r1.get("ends_at")
            is_expired = (
                r1["round_status"] == "closed"
                or r1["runtime_state"] == "closed"
                or (eff is not None and eff <= now)
            )
            if not is_expired:
                return
            already = self.connection.execute(
                "select id from public.submissions where team_id=%s and challenge_id=%s and status='submitted' limit 1",
                (team_id, r1["challenge_id"]),
            ).fetchone()
            if already:
                return
            draft = self.connection.execute(
                "select * from public.submission_drafts where team_id=%s and challenge_id=%s for update",
                (team_id, r1["challenge_id"]),
            ).fetchone()
            if not draft:
                return
            self._finalize_draft_record(
                team_id=team_id,
                challenge_id=r1["challenge_id"],
                challenge_title=r1["challenge_title"],
                draft=draft,
                idempotency_key=uuid5(NAMESPACE_DNS, f"auto-r1-{team_id}-{r1['challenge_id']}"),
                is_round_1=True,
                forced_remaining_seconds=0.0,
            )
        except Exception:
            pass

    def rounds(self) -> list[dict]:
        global _rounds_meta_payload, _rounds_meta_expires_at
        team_id = self.participant()["team_id"]
        use_cache = self._use_process_cache()
        if not (use_cache and _is_round1_active_not_expired_cached()):
            self._auto_finalize_expired_round1(team_id)

        if use_cache:
            now_mono = time.monotonic()
            cached_meta: list[dict] | None = None
            with _rounds_meta_lock:
                if _rounds_meta_payload is not None and now_mono < _rounds_meta_expires_at:
                    cached_meta = [dict(item) for item in _rounds_meta_payload]
            if cached_meta is None:
                cached_meta = self.connection.execute(
                    with_clock_minutes("""select r.*,
                         rc.state as runtime_state,
                         case when rc.started_at is null or rc.state in ('locked', 'paused', 'scheduled') then null
                              else coalesce(
                                rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                                  + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0)),
                                r.ends_at
                              ) end as effective_deadline,
                         (select count(*) from public.challenges c where c.round_id=r.id and c.published_at<=now())::int challenge_count
                       from public.rounds r
                       left join public.round_runtime_controls rc on rc.round_id=r.id
                       left join public.competition_schedules sc on sc.status='published'
                       left join public.competition_schedule_rounds sr on sr.schedule_id=sc.id and sr.round_id=r.id
                       order by r.sequence""")
                ).fetchall()
                with _rounds_meta_lock:
                    _rounds_meta_payload = [dict(item) for item in cached_meta]
                    _rounds_meta_expires_at = time.monotonic() + 3.0
            submitted_rows = self.connection.execute(
                """select c.round_id, count(distinct s.challenge_id)::int as submitted_count
                   from public.submissions s
                   join public.challenges c on c.id=s.challenge_id
                   where s.team_id=%s
                   group by c.round_id""",
                (team_id,),
            ).fetchall()
            sub_map = {r["round_id"]: r["submitted_count"] for r in submitted_rows}
            rows = []
            for item in cached_meta:
                row = dict(item)
                row["submitted_count"] = sub_map.get(row["id"], 0)
                complete = row["challenge_count"] > 0 and row["submitted_count"] >= row["challenge_count"]
                row["state"] = _round_state(row, complete)
                if row.get("runtime_state") in {"paused", "locked", "scheduled"}:
                    row["ends_at"] = None
                elif row.get("effective_deadline") is not None:
                    row["ends_at"] = row["effective_deadline"]
                rows.append(row)
            return rows

        rows = self.connection.execute(
            with_clock_minutes("""select r.*,
                 rc.state as runtime_state,
                 case when rc.started_at is null or rc.state in ('locked', 'paused', 'scheduled') then null
                      else coalesce(
                        rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                          + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0)),
                        r.ends_at
                      ) end as effective_deadline,
                 (select count(*) from public.challenges c where c.round_id=r.id and c.published_at<=now())::int challenge_count,
                 (select count(distinct s.challenge_id) from public.submissions s join public.challenges c on c.id=s.challenge_id
                    where s.team_id=%s and c.round_id=r.id)::int submitted_count
               from public.rounds r
               left join public.round_runtime_controls rc on rc.round_id=r.id
               left join public.competition_schedules sc on sc.status='published'
               left join public.competition_schedule_rounds sr on sr.schedule_id=sc.id and sr.round_id=r.id
               order by r.sequence"""), (team_id,)
        ).fetchall()
        for row in rows:
            complete = row["challenge_count"] > 0 and row["submitted_count"] >= row["challenge_count"]
            row["state"] = _round_state(row, complete)
            if row.get("runtime_state") in {"paused", "locked", "scheduled"}:
                row["ends_at"] = None
            elif row.get("effective_deadline") is not None:
                row["ends_at"] = row["effective_deadline"]
        return rows

    def round_detail(self, round_id: UUID) -> dict:
        row = self.connection.execute(
            with_clock_minutes("""select r.*,
                      rc.state as runtime_state,
                      case when rc.started_at is null or rc.state in ('locked', 'paused', 'scheduled') then null
                           else coalesce(
                             rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                               + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0)),
                             r.ends_at
                           ) end as effective_deadline
               from public.rounds r
               left join public.round_runtime_controls rc on rc.round_id=r.id
               left join public.competition_schedules sc on sc.status='published'
               left join public.competition_schedule_rounds sr on sr.schedule_id=sc.id and sr.round_id=r.id
               where r.id=%s"""),
            (round_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Round not found.")
        team_id = self.participant()["team_id"]
        count = self.connection.execute(
            "select count(*)::int from public.challenges where round_id=%s and published_at<=now()", (round_id,)
        ).fetchone()["count"]
        submitted = self.connection.execute(
            """select count(distinct s.challenge_id)::int from public.submissions s
               join public.challenges c on c.id=s.challenge_id where s.team_id=%s and c.round_id=%s""",
            (team_id, round_id),
        ).fetchone()["count"]
        if row.get("runtime_state") in {"paused", "locked", "scheduled"}:
            row["ends_at"] = None
        elif row.get("effective_deadline") is not None:
            row["ends_at"] = row["effective_deadline"]
        row.update(challenge_count=count, submitted_count=submitted,
                   state=_round_state(row, count > 0 and submitted >= count))
        if row["state"] in {"locked", "upcoming"}:
            raise HTTPException(403, "This round has not been released.")
        row["challenges"] = self.challenges(round_id=round_id)
        return row

    def challenges(self, round_id: UUID | None = None) -> list[dict]:
        team_id = self.participant()["team_id"]
        params: list = [team_id]
        where = ""
        if round_id:
            where = "and c.round_id=%s"
            params.append(round_id)
        return self.connection.execute(
            f"""select c.id, coalesce(c.slug,c.id::text) slug, c.round_id, c.title, c.description,
                       c.provider, c.briefing, c.deliverables, c.evaluation_criteria,
                       c.configuration, c.dataset_id, r.ends_at as deadline,
                       (select s.status from public.submissions s where s.team_id=%s and s.challenge_id=c.id
                          order by s.version desc limit 1) submission_status
                from public.challenges c join public.rounds r on r.id=c.round_id
                where c.published_at<=now() and r.status in ('open','closed')
                  and (r.starts_at is null or r.starts_at<=now()) {where}
                order by r.sequence, c.created_at""", params,
        ).fetchall()

    def challenge(self, challenge_id: UUID) -> dict:
        team_id = self.participant()["team_id"]
        row = self.connection.execute(
            """select c.id, coalesce(c.slug,c.id::text) slug, c.round_id, c.title, c.description,
                      c.provider, c.briefing, c.deliverables, c.evaluation_criteria,
                      c.configuration, c.dataset_id, r.ends_at as deadline,
                      (select s.status from public.submissions s where s.team_id=%s and s.challenge_id=c.id
                         order by s.version desc limit 1) submission_status
               from public.challenges c join public.rounds r on r.id=c.round_id
               where c.id=%s and c.published_at<=now() and r.status in ('open','closed')
                 and (r.starts_at is null or r.starts_at<=now())""",
            (team_id, challenge_id),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Challenge not found or not released.")
        return row

    def _ensure_open_challenge(self, challenge_id: UUID, *, grace_seconds: int = 0, submit_grace: bool = False) -> dict:
        """The challenge accepts work while the competition clock runs.

        submit_grace: also accept the team's automatic seal for SUBMIT_GRACE_SECONDS after
        time-up. Round 1 answers stay on the laptop until the seal, so the seal fired at
        00:00 must be able to save them.
        """
        if submit_grace:
            from app.services.competition_clock import read_clock

            clock = read_clock(self.connection)
            if clock.is_over and clock.in_submit_grace:
                challenge = self.connection.execute(
                    """select c.*, r.sequence round_sequence from public.challenges c
                       join public.rounds r on r.id=c.round_id where c.id=%s and c.published_at<=now()""",
                    (challenge_id,),
                ).fetchone()
                if not challenge:
                    raise HTTPException(404, "Challenge not found or not released.")
                return challenge
        return self._ensure_open_challenge_now(challenge_id, grace_seconds=grace_seconds)

    def _ensure_open_challenge_now(self, challenge_id: UUID, *, grace_seconds: int = 0) -> dict:
        challenge = self.connection.execute(
            with_clock_minutes("""select c.*, r.sequence round_sequence, r.status round_status, r.starts_at, r.ends_at,
                      coalesce(rc.state,case when r.status='open' then 'open' else r.status end) runtime_state,
                      case when rc.started_at is null or rc.state in ('locked', 'paused', 'scheduled') then null
                           else coalesce(
                             rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                               + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0)),
                             r.ends_at
                           ) end effective_deadline
               from public.challenges c join public.rounds r on r.id=c.round_id
               left join public.round_runtime_controls rc on rc.round_id=r.id
               left join public.competition_schedules s on s.status='published'
               left join public.competition_schedule_rounds sr on sr.schedule_id=s.id and sr.round_id=r.id
               where c.id=%s and c.published_at<=now()"""), (challenge_id,)
        ).fetchone()
        if not challenge:
            raise HTTPException(404, "Challenge not found or not released.")
        now = datetime.now(timezone.utc)
        if challenge["round_status"] != "open" or challenge["runtime_state"] in {"closed", "locked"} or (challenge["starts_at"] and challenge["starts_at"] > now):
            if challenge["round_status"] == "closed" or challenge["runtime_state"] == "closed":
                raise HTTPException(409, "The submission deadline has passed.")
            raise HTTPException(403, "This challenge is locked.")
        if challenge["runtime_state"] == "paused":
            raise HTTPException(423, "The organizer has paused this round; drafts remain preserved.")
        effective_end = challenge.get("effective_deadline") or challenge.get("ends_at")
        if effective_end and (effective_end + timedelta(seconds=max(0, grace_seconds))) <= now:
            raise HTTPException(409, "The submission deadline has passed.")
        return challenge

    def official_timers(self) -> dict:
        global _timers_cache_payload, _timers_cache_expires_at
        self.participant()
        use_cache = self._use_process_cache()
        if use_cache:
            now_mono = time.monotonic()
            with _timers_cache_lock:
                if _timers_cache_payload is not None and now_mono < _timers_cache_expires_at:
                    now_utc = datetime.now(timezone.utc)
                    cached_rounds = []
                    for r in _timers_cache_payload.get("rounds", []):
                        item = dict(r)
                        if item.get("state") == "open" and isinstance(item.get("effective_deadline"), datetime):
                            item["remaining_seconds"] = max(
                                0, int((item["effective_deadline"] - now_utc).total_seconds())
                            )
                        cached_rounds.append(item)
                    active = next((r for r in cached_rounds if r["state"] in {"open", "paused"}), None)
                    clock = dict(_timers_cache_payload.get("clock") or {})
                    if clock.get("state") == "open" and isinstance(clock.get("deadline"), datetime):
                        clock["remaining_seconds"] = max(0, int((clock["deadline"] - now_utc).total_seconds()))
                        if clock["remaining_seconds"] == 0:
                            clock["state"] = "closed"
                    return {
                        "server_time": now_utc,
                        "active_round_sequence": active["sequence"] if active else None,
                        "effective_deadline": active["effective_deadline"] if active else None,
                        "remaining_seconds": active["remaining_seconds"] if active else None,
                        "state": active["state"] if active else "locked",
                        "clock": clock,
                        "rounds": cached_rounds,
                    }

        rows = self.connection.execute(
            with_clock_minutes("""select r.id round_id,r.sequence,r.title,r.ends_at,rc.state,rc.revision,rc.started_at,rc.paused_at,
                      sr.allocated_minutes,rc.extension_seconds,rc.accumulated_pause_seconds,
                      case when rc.started_at is null or rc.state in ('locked', 'paused', 'scheduled') then null
                           else coalesce(
                             rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                               + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0)),
                             r.ends_at
                           ) end effective_deadline,
                      case when rc.state='paused' and rc.started_at is not null and rc.paused_at is not null then greatest(0,extract(epoch from
                           (rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                            + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0))-rc.paused_at)))::bigint
                           when rc.state='open' then greatest(0,extract(epoch from
                           (coalesce(
                             rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                               + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0)),
                             r.ends_at
                           )-now())))::bigint
                           else null end remaining_seconds
               from public.rounds r join public.round_runtime_controls rc on rc.round_id=r.id
               left join public.competition_schedules s on s.status='published'
               left join public.competition_schedule_rounds sr on sr.schedule_id=s.id and sr.round_id=r.id
               order by r.sequence""")
        ).fetchall()
        active = next((r for r in rows if r["state"] in {"open", "paused"}), None)
        from app.services.competition_clock import read_clock

        official = read_clock(self.connection)
        result = {
            "server_time": datetime.now(timezone.utc),
            "active_round_sequence": active["sequence"] if active else None,
            "effective_deadline": active["effective_deadline"] if active else None,
            "remaining_seconds": active["remaining_seconds"] if active else None,
            "state": active["state"] if active else "locked",
            # The one competition clock every round and the admin panel show.
            "clock": {
                "state": official.state,
                "deadline": official.deadline,
                "remaining_seconds": official.remaining_seconds,
                "revision": official.revision,
            },
            "rounds": rows,
        }
        if use_cache:
            with _timers_cache_lock:
                _timers_cache_payload = result
                _timers_cache_expires_at = time.monotonic() + 1.0
            # Time-up auto-submit starts from here (at most once per second per process).
            try:
                from app.core.config import get_settings
                from app.services.time_up import trigger_if_time_up

                trigger_if_time_up(official, get_settings())
            except Exception:
                logger.exception("Time-up check failed")
        return result

    def competition_clock(self, round_sequence: int = 1) -> dict:
        """Authoritative server clock for speed bonus calculation."""
        timers = self.official_timers()
        rounds_list = timers.get("rounds") or []
        target = next((r for r in rounds_list if r.get("sequence") == round_sequence), None)
        if not target:
            return {
                "remaining_seconds": timers.get("remaining_seconds"),
                "effective_deadline": timers.get("effective_deadline"),
                "allocated_seconds": float(clock_minutes() * 60),
                "state": timers.get("state", "open"),
            }
        allocated_mins = clock_minutes()
        ext_secs = max(0, int(target.get("extension_seconds") or 0))
        return {
            "remaining_seconds": target.get("remaining_seconds"),
            "effective_deadline": target.get("effective_deadline"),
            "allocated_seconds": (float(allocated_mins) * 60.0) + float(ext_secs),
            "state": target.get("state", "open"),
        }

    def datasets(self) -> list[dict]:
        self.participant()
        return self.connection.execute(
            """select d.id,d.name,d.round_id,r.title round_title,c.id challenge_id,d.description,
                      d.original_filename,d.media_type,d.size_bytes,d.row_count,d.column_count
               from public.datasets d join public.rounds r on r.id=d.round_id
               left join public.challenges c on c.dataset_id=d.id and c.published_at<=now()
               where d.visibility='released' and r.status in ('open','closed')
                 and (r.starts_at is null or r.starts_at<=now())
               order by r.sequence,d.name"""
        ).fetchall()

    def dataset(self, dataset_id: UUID) -> dict:
        self.participant()
        row = self.connection.execute(
            """select d.id,d.name,d.round_id,r.title round_title,c.id challenge_id,d.description,
                      d.original_filename,d.media_type,d.size_bytes,d.row_count,d.column_count,d.storage_path
               from public.datasets d join public.rounds r on r.id=d.round_id
               left join public.challenges c on c.dataset_id=d.id and c.published_at<=now()
               where d.id=%s and d.visibility='released' and r.status in ('open','closed')
                 and (r.starts_at is null or r.starts_at<=now())""",
            (dataset_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Dataset not found or not released.")
        return row

    def save_draft(self, challenge_id: UUID, answer: dict, code: str | None,
                   expected_revision: int | None) -> dict:
        challenge = self._ensure_open_challenge(challenge_id, submit_grace=True)
        team_id = self.participant()["team_id"]
        if challenge.get("round_sequence") == 1:
            already_submitted = self.connection.execute(
                "select id from public.submissions where team_id=%s and challenge_id=%s and status='submitted' limit 1",
                (team_id, challenge_id),
            ).fetchone()
            if already_submitted:
                raise HTTPException(409, "Round 1 audit has already been sealed and cannot be modified.")
        current = self.connection.execute(
            "select revision, structured_answer from public.submission_drafts where team_id=%s and challenge_id=%s for update",
            (team_id, challenge_id),
        ).fetchone()
        if expected_revision is not None and challenge.get("round_sequence") != 1 and (not current or current["revision"] != expected_revision):
            raise HTTPException(409, "The draft changed in another session. Reload before saving again.")
        merged_answer = dict(answer or {})
        if challenge.get("round_sequence") == 1 and current and isinstance(current.get("structured_answer"), dict):
            prev_ans = current["structured_answer"]
            if "uploaded_files" in prev_ans and "uploaded_files" not in merged_answer:
                merged_answer["uploaded_files"] = prev_ans["uploaded_files"]
            for q_num in range(1, 9):
                for key in (
                    f"q{q_num}_answer",
                    f"q{q_num}_part1",
                    f"q{q_num}_part2",
                    f"q{q_num}_answer_part2",
                ):
                    old_val = prev_ans.get(key)
                    if isinstance(old_val, str) and old_val.strip():
                        merged_answer[key] = old_val
        saved = self.connection.execute(
            """insert into public.submission_drafts(team_id,challenge_id,structured_answer,code)
               values(%s,%s,%s,%s) on conflict(team_id,challenge_id) do update set
                 structured_answer=excluded.structured_answer,
                 code=coalesce(nullif(excluded.code, ''), submission_drafts.code),
                 revision=submission_drafts.revision+1, updated_at=now()
               returning *""", (team_id, challenge_id, Jsonb(merged_answer), code),
        ).fetchone()
        files = self.connection.execute(
            """select id,original_filename,media_type,size_bytes,created_at
               from public.submission_draft_files where draft_id=%s order by created_at""",
            (saved["id"],),
        ).fetchall()
        return {**saved, "challenge_title": challenge["title"], "files": files}

    def ensure_draft(self, challenge_id: UUID) -> dict:
        challenge = self._ensure_open_challenge(challenge_id, submit_grace=True)
        team_id = self.participant()["team_id"]
        if challenge.get("round_sequence") == 1:
            already_submitted = self.connection.execute(
                "select id from public.submissions where team_id=%s and challenge_id=%s and status='submitted' limit 1",
                (team_id, challenge_id),
            ).fetchone()
            if already_submitted:
                raise HTTPException(409, "Round 1 audit has already been sealed and cannot be modified.")
        return self.connection.execute(
            """insert into public.submission_drafts(team_id,challenge_id) values(%s,%s)
               on conflict(team_id,challenge_id) do update set updated_at=submission_drafts.updated_at
               returning *""", (team_id, challenge_id),
        ).fetchone()

    def add_draft_file(self, draft: dict, *, path: str, filename: str, media_type: str,
                       size: int, digest: str) -> dict:
        return self.connection.execute(
            """insert into public.submission_draft_files
               (draft_id,team_id,storage_path,original_filename,media_type,size_bytes,sha256)
               values(%s,%s,%s,%s,%s,%s,%s) returning id,original_filename,media_type,size_bytes,sha256,created_at""",
            (draft["id"], draft["team_id"], path, filename, media_type, size, digest),
        ).fetchone()

    def submissions(self) -> dict:
        team_id = self.participant()["team_id"]
        self._auto_finalize_expired_round1(team_id)
        drafts = self.connection.execute(
            """select d.*, c.title challenge_title,
                      coalesce((
                        select jsonb_agg(jsonb_build_object(
                          'id', sf.id, 'original_filename', sf.original_filename,
                          'media_type', sf.media_type, 'size_bytes', sf.size_bytes, 'created_at', sf.created_at
                        ) order by sf.created_at)
                        from public.submission_draft_files sf where sf.draft_id = d.id
                      ), '[]'::jsonb) as files
               from public.submission_drafts d
               join public.challenges c on c.id=d.challenge_id
               where d.team_id=%s order by d.updated_at desc""",
            (team_id,),
        ).fetchall()
        finals = self.connection.execute(
            """select s.*, c.title challenge_title,
                      coalesce((
                        select jsonb_agg(jsonb_build_object(
                          'id', sf.id, 'original_filename', sf.original_filename,
                          'media_type', sf.media_type, 'size_bytes', sf.size_bytes, 'created_at', sf.created_at
                        ) order by sf.created_at)
                        from public.submission_files sf where sf.submission_id = s.id
                      ), '[]'::jsonb) as files
               from public.submissions s
               join public.challenges c on c.id=s.challenge_id
               where s.team_id=%s
               order by s.submitted_at desc""", (team_id,),
        ).fetchall()
        return {"drafts": drafts, "submissions": finals}

    def _finalize_draft_record(
        self,
        *,
        team_id: UUID,
        challenge_id: UUID,
        challenge_title: str,
        draft: dict,
        idempotency_key: UUID,
        is_round_1: bool,
        forced_remaining_seconds: float | None = None,
    ) -> dict:
        files = self.connection.execute(
            "select * from public.submission_draft_files where draft_id=%s order by created_at", (draft["id"],)
        ).fetchall()
        if not is_round_1 and not draft["structured_answer"] and not draft["code"] and not files:
            raise HTTPException(422, "The draft has no answer or evidence to submit.")
        version = self.connection.execute(
            "select coalesce(max(version),0)+1 next from public.submissions where team_id=%s and challenge_id=%s",
            (team_id, challenge_id),
        ).fetchone()["next"]
        kind = "combined" if files and (draft["structured_answer"] or draft["code"]) else "file" if files else "code" if draft["code"] else "structured"
        submission = self.connection.execute(
            """insert into public.submissions(team_id,challenge_id,submission_type,file_path,code,structured_answer,
                 version,idempotency_key,status,finalized_at) values(%s,%s,%s,%s,%s,%s,%s,%s,'submitted',now()) returning *""",
            (team_id, challenge_id, kind, files[0]["storage_path"] if files else None, draft["code"],
             Jsonb(draft.get("structured_answer") or {}), version, idempotency_key),
        ).fetchone()
        submitted_files = []
        for file in files:
            submitted_files.append(self.connection.execute(
                """insert into public.submission_files(submission_id,team_id,storage_path,original_filename,media_type,size_bytes,sha256)
                   values(%s,%s,%s,%s,%s,%s,%s)
                   returning id,original_filename,media_type,size_bytes,created_at""",
                (submission["id"], team_id, file["storage_path"], file["original_filename"],
                 file["media_type"], file["size_bytes"], file["sha256"]),
            ).fetchone())
        self.connection.execute("delete from public.submission_drafts where id=%s", (draft["id"],))
        self.connection.execute(
            """insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
               values(%s,'submission.finalized','submission',%s,%s)""",
            (self.user.id, submission["id"], Jsonb({"version": version, "challenge_id": str(challenge_id)})),
        )
        submission["challenge_title"] = challenge_title
        submission["files"] = submitted_files

        if is_round_1:
            try:
                self._evaluate_round_1_submission(
                    submission["id"],
                    draft.get("structured_answer") or {},
                    draft.get("code"),
                    submitted_files,
                    forced_remaining_seconds=forced_remaining_seconds,
                )
            except Exception:
                pass
        return submission

    def finalize(self, challenge_id: UUID, idempotency_key: UUID) -> dict:
        team_id = self.participant()["team_id"]
        self.connection.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (f"{team_id}:{challenge_id}",))

        # Check idempotent replay or existing Round 1 sealed submission first
        existing = self.connection.execute(
            """select s.*, c.title challenge_title, r.sequence round_sequence
               from public.submissions s
               join public.challenges c on c.id=s.challenge_id
               join public.rounds r on r.id=c.round_id
               where s.team_id=%s and (
                   s.idempotency_key=%s
                   or (r.sequence=1 and s.challenge_id=%s and s.status='submitted')
               )
               order by s.version desc limit 1""",
            (team_id, idempotency_key, challenge_id),
        ).fetchone()
        if existing:
            existing["files"] = self.connection.execute(
                "select id,original_filename,media_type,size_bytes,created_at from public.submission_files where submission_id=%s",
                (existing["id"],),
            ).fetchall()
            return existing

        forced_remaining_seconds: float | None = None
        try:
            # Allow 3-second grace window for in-flight deadline submissions
            challenge = self._ensure_open_challenge(challenge_id, grace_seconds=3, submit_grace=True)
        except HTTPException as exc:
            if exc.status_code not in {403, 409}:
                raise
            # If Round 1 deadline just passed and team hasn't sealed yet, auto-finalize whatever they recorded
            ch_row = self.connection.execute(
                """select c.*, r.sequence round_sequence from public.challenges c
                   join public.rounds r on r.id=c.round_id where c.id=%s""",
                (challenge_id,),
            ).fetchone()
            if not ch_row or ch_row.get("round_sequence") != 1:
                raise
            challenge = ch_row
            forced_remaining_seconds = 0.0

        is_round_1 = bool(challenge.get("round_sequence") == 1)
        draft = self.connection.execute(
            "select * from public.submission_drafts where team_id=%s and challenge_id=%s for update",
            (team_id, challenge_id),
        ).fetchone()
        if not draft:
            if is_round_1:
                # Create an empty draft so deadline auto-submit seals Round 1 even if 0 answers were recorded
                draft = self.connection.execute(
                    """insert into public.submission_drafts(team_id,challenge_id,structured_answer,code)
                       values(%s,%s,'{}'::jsonb,null)
                       on conflict(team_id,challenge_id) do update set updated_at=now()
                       returning *""",
                    (team_id, challenge_id),
                ).fetchone()
            else:
                raise HTTPException(409, "Save a draft before finalizing the solution.")

        return self._finalize_draft_record(
            team_id=team_id,
            challenge_id=challenge_id,
            challenge_title=challenge["title"],
            draft=draft,
            idempotency_key=idempotency_key,
            is_round_1=is_round_1,
            forced_remaining_seconds=forced_remaining_seconds,
        )

    def _evaluate_round_1_submission(
        self,
        submission_id: UUID,
        structured: dict,
        code: str | None,
        files: list[dict],
        *,
        forced_remaining_seconds: float | None = None,
    ) -> None:
        from app.services.evaluator import compute_round1_evaluation

        remaining_seconds: float | None = forced_remaining_seconds
        allocated_seconds: float = 7200.0
        if remaining_seconds is None:
            try:
                clock = self.competition_clock(1)
                if clock.get("allocated_seconds") is not None:
                    allocated_seconds = float(clock["allocated_seconds"])
                if clock.get("remaining_seconds") is not None:
                    remaining_seconds = max(0.0, float(clock["remaining_seconds"]))
                elif isinstance(clock.get("effective_deadline"), datetime):
                    remaining_seconds = max(
                        0.0, (clock["effective_deadline"] - datetime.now(timezone.utc)).total_seconds()
                    )
            except Exception:
                pass
        if remaining_seconds is None:
            try:
                r1_row = self.connection.execute(
                    "select ends_at from public.rounds where sequence=1 limit 1"
                ).fetchone()
                if r1_row and isinstance(r1_row.get("ends_at"), datetime):
                    remaining_seconds = max(
                        0.0, (r1_row["ends_at"] - datetime.now(timezone.utc)).total_seconds()
                    )
            except Exception:
                pass
        # Never trust client-supplied structured["remaining_seconds"] for official scoring.
        if remaining_seconds is None:
            remaining_seconds = 0.0

        total_score, details = compute_round1_evaluation(
            structured,
            code,
            files,
            remaining_seconds=remaining_seconds,
            allocated_seconds=allocated_seconds,
        )

        def _persist() -> None:
            self.connection.execute(
                """insert into public.evaluation_results(submission_id, automated_score, evaluation_details)
                   values(%s, %s, %s)
                   on conflict(submission_id) do update set automated_score=excluded.automated_score, evaluation_details=excluded.evaluation_details""",
                (submission_id, total_score, Jsonb(details)),
            )
            self.connection.execute(
                """insert into public.evaluation_jobs(submission_id, status, completed_at)
                   values(%s, 'completed', now())
                   on conflict(submission_id) do update set status='completed', completed_at=now()""",
                (submission_id,),
            )
            sub_info = self.connection.execute(
                """select s.team_id, c.round_id from public.submissions s
                   join public.challenges c on c.id=s.challenge_id where s.id=%s""",
                (submission_id,),
            ).fetchone()
            if sub_info:
                self.connection.execute(
                    """insert into public.scores(team_id, round_id, automated_score, updated_at)
                       values(%s, %s, %s, now())
                       on conflict(team_id, round_id) do update set
                           automated_score=excluded.automated_score,
                           updated_at=now()""",
                    (sub_info["team_id"], sub_info["round_id"], total_score),
                )

        if isinstance(self.connection, psycopg.Connection):
            with self.connection.transaction():
                _persist()
        else:
            _persist()

    def story_events(self) -> list[dict]:
        global _story_meta_payload, _story_meta_expires_at
        self.participant()
        if self._use_process_cache():
            now_mono = time.monotonic()
            cached_events: list[dict] | None = None
            with _story_meta_lock:
                if _story_meta_payload is not None and now_mono < _story_meta_expires_at:
                    cached_events = [dict(item) for item in _story_meta_payload]
            if cached_events is None:
                cached_events = self.connection.execute(
                    """select e.id,e.round_id,e.event_type,e.title,e.content,e.speaker,e.visibility,e.published_at
                       from public.story_events e
                       where e.status='published' and e.published_at<=now()
                         and (e.round_id is null or exists(select 1 from public.rounds r where r.id=e.round_id and r.status in ('open','closed')))
                       order by e.published_at desc,e.id"""
                ).fetchall()
                with _story_meta_lock:
                    _story_meta_payload = [dict(item) for item in cached_events]
                    _story_meta_expires_at = time.monotonic() + 3.0
            reads = self.connection.execute(
                "select event_id, read_at from public.story_event_reads where user_id=%s",
                (self.user.id,),
            ).fetchall()
            read_map = {r["event_id"]: r["read_at"] for r in reads}
            return [{**item, "read_at": read_map.get(item["id"])} for item in cached_events]
        return self.connection.execute(
            """select e.id,e.round_id,e.event_type,e.title,e.content,e.speaker,e.visibility,e.published_at,rd.read_at
               from public.story_events e left join public.story_event_reads rd on rd.event_id=e.id and rd.user_id=%s
               where e.status='published' and e.published_at<=now()
                 and (e.round_id is null or exists(select 1 from public.rounds r where r.id=e.round_id and r.status in ('open','closed')))
               order by e.published_at desc,e.id""", (self.user.id,),
        ).fetchall()

    def mark_story_read(self, event_id: UUID) -> dict:
        visible = {row["id"] for row in self.story_events()}
        if event_id not in visible:
            raise HTTPException(404, "Story message not found or not released.")
        return self.connection.execute(
            """insert into public.story_event_reads(event_id,user_id) values(%s,%s)
               on conflict(event_id,user_id) do update set read_at=story_event_reads.read_at
               returning event_id,read_at""", (event_id, self.user.id),
        ).fetchone()
