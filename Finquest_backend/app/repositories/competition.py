from datetime import datetime, timezone
from uuid import UUID

import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser


def _round_state(row: dict, completed: bool = False) -> str:
    now = datetime.now(timezone.utc)
    if completed:
        return "completed"
    if row["status"] == "closed" or (row["ends_at"] and row["ends_at"] <= now):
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

    def participant(self) -> dict:
        if self._participant is not None:
            return self._participant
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
        return self.connection.execute(
            """insert into public.profiles(user_id,display_name,intro_completed_at)
               values(%s,%s,now()) on conflict(user_id) do update set
                 intro_completed_at=coalesce(profiles.intro_completed_at,excluded.intro_completed_at),
                 updated_at=now()
               returning intro_completed_at""",
            (self.user.id, participant["display_name"]),
        ).fetchone()

    def rounds(self) -> list[dict]:
        team_id = self.participant()["team_id"]
        rows = self.connection.execute(
            """select r.*,
                 (select count(*) from public.challenges c where c.round_id=r.id and c.published_at<=now())::int challenge_count,
                 (select count(distinct s.challenge_id) from public.submissions s join public.challenges c on c.id=s.challenge_id
                    where s.team_id=%s and c.round_id=r.id)::int submitted_count
               from public.rounds r order by r.sequence""", (team_id,)
        ).fetchall()
        for row in rows:
            complete = row["challenge_count"] > 0 and row["submitted_count"] >= row["challenge_count"]
            row["state"] = _round_state(row, complete)
        return rows

    def round_detail(self, round_id: UUID) -> dict:
        row = self.connection.execute("select * from public.rounds where id=%s", (round_id,)).fetchone()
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

    def _ensure_open_challenge(self, challenge_id: UUID) -> dict:
        challenge = self.connection.execute(
            """select c.*, r.status round_status, r.starts_at, r.ends_at,
                      coalesce(rc.state,case when r.status='open' then 'open' else r.status end) runtime_state
               from public.challenges c join public.rounds r on r.id=c.round_id
               left join public.round_runtime_controls rc on rc.round_id=r.id
               where c.id=%s and c.published_at<=now()""", (challenge_id,)
        ).fetchone()
        if not challenge:
            raise HTTPException(404, "Challenge not found or not released.")
        now = datetime.now(timezone.utc)
        if challenge["round_status"] != "open" or (challenge["starts_at"] and challenge["starts_at"] > now):
            raise HTTPException(403, "This challenge is locked.")
        if challenge["runtime_state"] == "paused":
            raise HTTPException(423, "The organizer has paused this round; drafts remain preserved.")
        if challenge["ends_at"] and challenge["ends_at"] <= now:
            raise HTTPException(409, "The submission deadline has passed.")
        return challenge

    def official_timers(self) -> dict:
        self.participant()
        rows = self.connection.execute(
            """select r.id round_id,r.sequence,r.title,r.ends_at,rc.state,rc.revision,rc.started_at,rc.paused_at,
                      sr.allocated_minutes,rc.extension_seconds,rc.accumulated_pause_seconds,
                      case when rc.started_at is null then r.ends_at
                           else coalesce(
                             r.ends_at,
                             rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                               + make_interval(secs=>rc.extension_seconds+rc.accumulated_pause_seconds)
                           ) end effective_deadline,
                      case when rc.state='paused' and rc.started_at is not null and rc.paused_at is not null then greatest(0,extract(epoch from
                           (rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                            + make_interval(secs=>rc.extension_seconds+rc.accumulated_pause_seconds)-rc.paused_at)))::bigint
                           when rc.state='open' then greatest(0,extract(epoch from
                           (coalesce(
                             r.ends_at,
                             rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                               + make_interval(secs=>rc.extension_seconds+rc.accumulated_pause_seconds)
                           )-now())))::bigint
                           else null end remaining_seconds
               from public.rounds r join public.round_runtime_controls rc on rc.round_id=r.id
               left join public.competition_schedules s on s.status='published'
               left join public.competition_schedule_rounds sr on sr.schedule_id=s.id and sr.round_id=r.id
               order by r.sequence"""
        ).fetchall()
        active = next((r for r in rows if r["state"] in {"open", "paused"}), None)
        return {
            "server_time": datetime.now(timezone.utc),
            "active_round_sequence": active["sequence"] if active else None,
            "effective_deadline": active["effective_deadline"] if active else None,
            "remaining_seconds": active["remaining_seconds"] if active else None,
            "state": active["state"] if active else "locked",
            "rounds": rows,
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
        challenge = self._ensure_open_challenge(challenge_id)
        team_id = self.participant()["team_id"]
        current = self.connection.execute(
            "select revision from public.submission_drafts where team_id=%s and challenge_id=%s for update",
            (team_id, challenge_id),
        ).fetchone()
        if expected_revision is not None and (not current or current["revision"] != expected_revision):
            raise HTTPException(409, "The draft changed in another session. Reload before saving again.")
        saved = self.connection.execute(
            """insert into public.submission_drafts(team_id,challenge_id,structured_answer,code)
               values(%s,%s,%s,%s) on conflict(team_id,challenge_id) do update set
                 structured_answer=excluded.structured_answer, code=excluded.code,
                 revision=submission_drafts.revision+1, updated_at=now()
               returning *""", (team_id, challenge_id, Jsonb(answer), code),
        ).fetchone()
        files = self.connection.execute(
            """select id,original_filename,media_type,size_bytes,created_at
               from public.submission_draft_files where draft_id=%s order by created_at""",
            (saved["id"],),
        ).fetchall()
        return {**saved, "challenge_title": challenge["title"], "files": files}

    def ensure_draft(self, challenge_id: UUID) -> dict:
        self._ensure_open_challenge(challenge_id)
        team_id = self.participant()["team_id"]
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

    def finalize(self, challenge_id: UUID, idempotency_key: UUID) -> dict:
        challenge = self._ensure_open_challenge(challenge_id)
        team_id = self.participant()["team_id"]
        existing = self.connection.execute(
            """select s.*,c.title challenge_title from public.submissions s join public.challenges c on c.id=s.challenge_id
               where s.team_id=%s and s.idempotency_key=%s""", (team_id, idempotency_key),
        ).fetchone()
        if existing:
            existing["files"] = self.connection.execute(
                "select id,original_filename,media_type,size_bytes,created_at from public.submission_files where submission_id=%s",
                (existing["id"],),
            ).fetchall()
            return existing
        self.connection.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (f"{team_id}:{challenge_id}",))
        draft = self.connection.execute(
            "select * from public.submission_drafts where team_id=%s and challenge_id=%s for update",
            (team_id, challenge_id),
        ).fetchone()
        if not draft:
            raise HTTPException(409, "Save a draft before finalizing the solution.")
        files = self.connection.execute(
            "select * from public.submission_draft_files where draft_id=%s order by created_at", (draft["id"],)
        ).fetchall()
        if not draft["structured_answer"] and not draft["code"] and not files:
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
             Jsonb(draft["structured_answer"]), version, idempotency_key),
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
            (self.user.id, submission["id"], Jsonb({"version": version, "challenge_id": str(challenge["id"])})),
        )
        submission["challenge_title"] = challenge["title"]
        submission["files"] = submitted_files

        # Evaluate Round 1 automated grading immediately
        round_info = self.connection.execute(
            "select r.sequence from public.challenges c join public.rounds r on r.id=c.round_id where c.id=%s",
            (challenge_id,),
        ).fetchone()
        if round_info and round_info["sequence"] == 1:
            try:
                self._evaluate_round_1_submission(
                    submission["id"],
                    draft.get("structured_answer") or {},
                    draft.get("code"),
                    submitted_files,
                )
            except Exception:
                pass

        return submission

    def _evaluate_round_1_submission(
        self, submission_id: UUID, structured: dict, code: str | None, files: list[dict]
    ) -> None:
        from app.services.evaluator import compute_round1_evaluation

        remaining_seconds = None
        try:
            clock = self.competition_clock()
            remaining_seconds = clock.get("remaining_seconds")
        except Exception:
            pass
        if remaining_seconds is None and structured and "remaining_seconds" in structured:
            try:
                remaining_seconds = float(structured["remaining_seconds"])
            except (ValueError, TypeError):
                remaining_seconds = None

        total_score, details = compute_round1_evaluation(
            structured, code, files, remaining_seconds=remaining_seconds
        )

        # Persist to evaluation_results and evaluation_jobs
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

        # Also update public.scores for leaderboard and admin results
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

    def story_events(self) -> list[dict]:
        self.participant()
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
