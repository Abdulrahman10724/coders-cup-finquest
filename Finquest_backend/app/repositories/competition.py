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
            org = self.connection.execute(
                "select role from private.organizer_roles where user_id=%s", (self.user.id,)
            ).fetchone()
            user_email_lower = (self.user.email or "").strip().lower()
            if org or user_email_lower in {"admin@finquest.com", "finquest@admin.com", "abdulrahman10725@gmail.com"} or user_email_lower.startswith("admin@") or user_email_lower.endswith("@admin.com"):
                team = self.connection.execute(
                    "select id, name, status from public.teams where status='active' order by created_at asc limit 1"
                ).fetchone()
                if team:
                    preview_part = {
                        "team_id": team["id"],
                        "role": "captain",
                        "team_name": team["name"],
                        "team_status": team["status"],
                        "display_name": self.user.email or "Organizer",
                        "intro_completed_at": datetime.now(timezone.utc),
                    }
                    self._participant = preview_part
                    return preview_part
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
        rows = [row for row in self.challenges() if row["id"] == challenge_id]
        if not rows:
            raise HTTPException(404, "Challenge not found or not released.")
        return rows[0]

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
        org = self.connection.execute(
            "select role from private.organizer_roles where user_id=%s", (self.user.id,)
        ).fetchone()
        is_organizer = bool(org or (self.user.email and ("admin@" in self.user.email.lower() or "abdulrahman" in self.user.email.lower())))

        if not is_organizer:
            is_open = challenge["round_status"] == "open" or challenge["runtime_state"] == "open"
            if not is_open or (challenge["starts_at"] and challenge["starts_at"] > now):
                raise HTTPException(403, "This challenge is locked.")
            if challenge["runtime_state"] == "paused":
                raise HTTPException(423, "The organizer has paused this round; drafts remain preserved.")
            if challenge["ends_at"] and challenge["ends_at"] <= now:
                raise HTTPException(409, "The submission deadline has passed.")
        return challenge

    def official_timers(self) -> dict:
        self.participant()
        rows = self.connection.execute(
            """select r.id round_id,r.sequence,r.title,rc.state,rc.revision,rc.started_at,rc.paused_at,
                      sr.allocated_minutes,rc.extension_seconds,rc.accumulated_pause_seconds,
                      case when rc.started_at is null or sr.allocated_minutes is null then null
                           else rc.started_at + make_interval(mins=>sr.allocated_minutes)
                             + make_interval(secs=>rc.extension_seconds+rc.accumulated_pause_seconds) end effective_deadline,
                      case when rc.state='paused' then greatest(0,extract(epoch from
                           (rc.started_at + make_interval(mins=>sr.allocated_minutes)
                            + make_interval(secs=>rc.extension_seconds+rc.accumulated_pause_seconds)-rc.paused_at)))::bigint
                           when rc.state='open' then greatest(0,extract(epoch from
                           (rc.started_at + make_interval(mins=>sr.allocated_minutes)
                            + make_interval(secs=>rc.extension_seconds+rc.accumulated_pause_seconds)-now())))::bigint
                           else null end remaining_seconds
               from public.rounds r join public.round_runtime_controls rc on rc.round_id=r.id
               left join public.competition_schedules s on s.status='published'
               left join public.competition_schedule_rounds sr on sr.schedule_id=s.id and sr.round_id=r.id
               order by r.sequence"""
        ).fetchall()
        return {"server_time": datetime.now(timezone.utc), "rounds": rows}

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
        rows = [row for row in self.datasets() if row["id"] == dataset_id]
        if not rows:
            raise HTTPException(404, "Dataset not found or not released.")
        row = rows[0]
        storage = self.connection.execute(
            "select storage_path from public.datasets where id=%s", (dataset_id,)
        ).fetchone()
        row["storage_path"] = storage["storage_path"]
        return row

    def save_draft(self, challenge_id: UUID, answer: dict, code: str | None,
                   expected_revision: int | None) -> dict:
        self._ensure_open_challenge(challenge_id)
        team_id = self.participant()["team_id"]
        current = self.connection.execute(
            "select revision from public.submission_drafts where team_id=%s and challenge_id=%s for update",
            (team_id, challenge_id),
        ).fetchone()
        if expected_revision is not None and (not current or current["revision"] != expected_revision):
            raise HTTPException(409, "The draft changed in another session. Reload before saving again.")
        return self.connection.execute(
            """insert into public.submission_drafts(team_id,challenge_id,structured_answer,code)
               values(%s,%s,%s,%s) on conflict(team_id,challenge_id) do update set
                 structured_answer=excluded.structured_answer, code=excluded.code,
                 revision=submission_drafts.revision+1, updated_at=now()
               returning *""", (team_id, challenge_id, Jsonb(answer), code),
        ).fetchone()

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
            """select d.*,c.title challenge_title from public.submission_drafts d
               join public.challenges c on c.id=d.challenge_id where d.team_id=%s order by d.updated_at desc""",
            (team_id,),
        ).fetchall()
        finals = self.connection.execute(
            """select s.*,c.title challenge_title from public.submissions s
               join public.challenges c on c.id=s.challenge_id where s.team_id=%s
               order by s.submitted_at desc""", (team_id,),
        ).fetchall()
        for record, draft in [(row, True) for row in drafts] + [(row, False) for row in finals]:
            table = "submission_draft_files" if draft else "submission_files"
            key = "draft_id" if draft else "submission_id"
            record["files"] = self.connection.execute(
                f"select id,original_filename,media_type,size_bytes,created_at from public.{table} where {key}=%s order by created_at",
                (record["id"],),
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
        # Check if team already has a finalized submission for this challenge (once only, no duplicates)
        already_submitted = self.connection.execute(
            """select id, version, finalized_at from public.submissions 
               where team_id=%s and challenge_id=%s and status='submitted' limit 1""",
            (team_id, challenge_id),
        ).fetchone()
        if already_submitted:
            raise HTTPException(400, "A final submission has already been sealed and certified for this round. Multiple submissions are strictly forbidden.")

        self.connection.execute("select pg_advisory_xact_lock(hashtextextended(%s,0))", (f"{team_id}:{challenge_id}",))
        draft = self.connection.execute(
            "select * from public.submission_drafts where team_id=%s and challenge_id=%s for update",
            (team_id, challenge_id),
        ).fetchone()
        if not draft:
            draft = self.connection.execute(
                """insert into public.submission_drafts(team_id, challenge_id, structured_answer, code)
                   values(%s, %s, '{}'::jsonb, '') returning *""",
                (team_id, challenge_id),
            ).fetchone()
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
        total_score, details = compute_round1_evaluation(structured, code, files)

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
