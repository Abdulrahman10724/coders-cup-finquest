from datetime import datetime, timezone
from uuid import UUID

import psycopg
from fastapi import HTTPException
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser

ROLE_PERMISSIONS = {
    "super_admin": {"teams.write", "credentials.write", "rounds.write", "schedule.write", "content.write", "submissions.read", "judging.write", "results.write", "announcements.write", "audit.read"},
    "organizer": {"teams.write", "credentials.write", "rounds.write", "schedule.write", "submissions.read", "announcements.write", "audit.read"},
    "judge": {"submissions.read", "judging.write"},
    "support": {"teams.read", "monitor.read"},
}


class AdminRepository:
    def __init__(self, connection: psycopg.Connection, user: AuthenticatedUser, role: str):
        self.connection, self.user, self.role = connection, user, role

    def require(self, permission: str) -> None:
        if permission not in ROLE_PERMISSIONS.get(self.role, set()):
            raise HTTPException(403, "Your administrative role cannot perform this operation.")

    def audit(self, action: str, resource_type: str, resource_id: UUID | None, metadata: dict) -> None:
        self.connection.execute(
            """insert into public.audit_logs(actor_user_id,action,resource_type,resource_id,metadata)
               values(%s,%s,%s,%s,%s)""",
            (self.user.id, action, resource_type, resource_id, Jsonb({"actor_role": self.role, **metadata})),
        )

    def dashboard(self) -> dict:
        counts = self.connection.execute(
            """select count(*)::int total_teams,
                      count(*) filter(where status='active')::int active_teams
               from public.teams"""
        ).fetchone()
        roster = self.connection.execute("select count(*)::int total_participants from public.team_roster").fetchone()
        rounds = self.connection.execute(
            """select r.id,r.sequence,r.title,c.state,c.revision,c.started_at,c.paused_at,
                      c.accumulated_pause_seconds,c.extension_seconds,r.ends_at
               from public.rounds r join public.round_runtime_controls c on c.round_id=r.id
               order by r.sequence"""
        ).fetchall()
        submission_counts = self.connection.execute(
            """select r.sequence,count(distinct s.team_id)::int completed
               from public.rounds r left join public.challenges ch on ch.round_id=r.id
               left join public.submissions s on s.challenge_id=ch.id and s.finalized_at is not null
               group by r.sequence"""
        ).fetchall()
        recent = self.connection.execute(
            """select s.id,s.team_id,t.name team_name,r.sequence round_sequence,ch.title,s.submitted_at
               from public.submissions s join public.teams t on t.id=s.team_id
               join public.challenges ch on ch.id=s.challenge_id join public.rounds r on r.id=ch.round_id
               order by s.submitted_at desc limit 8"""
        ).fetchall()
        return {**counts, **roster, "rounds": rounds,
                "round_completion": {str(row["sequence"]): row["completed"] for row in submission_counts},
                "recent_submissions": recent, "server_time": datetime.now(timezone.utc)}

    def teams(self, search: str | None = None, status: str | None = None, limit: int = 50, offset: int = 0) -> list[dict]:
        params: list = []
        clauses = []
        if search:
            clauses.append("(t.name ilike %s or t.id::text ilike %s or a.login_id ilike %s)")
            term = f"%{search}%"; params.extend([term, term, term])
        if status:
            clauses.append("t.status=%s"); params.append(status)
        where = "where " + " and ".join(clauses) if clauses else ""
        params.extend([limit, offset])
        return self.connection.execute(
            f"""select t.id,t.name,t.status,a.login_id,a.status login_status,
                       max(ro.display_name) filter(where ro.designation='captain') captain,
                       count(distinct ro.id)::int member_count,
                       case when exists(select 1 from public.submissions s join public.challenges c on c.id=s.challenge_id join public.rounds r on r.id=c.round_id where s.team_id=t.id and r.sequence=1) then 'submitted' else 'not_started' end round_1_status,
                       case when exists(select 1 from public.loan_contracts lc where lc.team_id=t.id) then 'finalized' else 'not_started' end round_2_status,
                       case when exists(select 1 from public.round3_game_sessions gs where gs.team_id=t.id and gs.status='completed') then 'completed' when exists(select 1 from public.round3_game_sessions gs where gs.team_id=t.id) then 'in_progress' else 'not_started' end round_3_status,
                       greatest(max(s.submitted_at),max(gs.updated_at),t.created_at) last_activity_at
                from public.teams t left join private.team_login_accounts a on a.team_id=t.id
                left join public.team_roster ro on ro.team_id=t.id
                left join public.submissions s on s.team_id=t.id
                left join public.round3_game_sessions gs on gs.team_id=t.id
                {where} group by t.id,a.login_id,a.status order by t.created_at desc limit %s offset %s""", params,
        ).fetchall()

    def create_team(self, *, name: str, login_id: str, auth_user_id: UUID, members: list[dict]) -> dict:
        self.require("teams.write")
        try:
            team = self.connection.execute(
                "insert into public.teams(name) values(%s) returning *", (name,)
            ).fetchone()
            self.connection.execute(
                """insert into private.team_login_accounts(team_id,auth_user_id,login_id,issued_by)
                   values(%s,%s,%s,%s)""", (team["id"], auth_user_id, login_id, self.user.id),
            )
            self.connection.execute(
                "insert into public.team_members(team_id,user_id,role) values(%s,%s,'captain')",
                (team["id"], auth_user_id),
            )
            self.connection.execute(
                "insert into public.profiles(user_id,display_name) values(%s,%s)",
                (auth_user_id, name),
            )
            for member in members:
                self.connection.execute(
                    """insert into public.team_roster(team_id,display_name,designation,contact_email)
                       values(%s,%s,%s,%s)""",
                    (team["id"], member["display_name"], member["designation"], member.get("contact_email")),
                )
            self.audit("admin.team.created", "team", team["id"], {"login_id": login_id, "member_count": len(members)})
            return team
        except UniqueViolation as exc:
            raise HTTPException(409, "The team name or login identifier is already in use.") from exc

    def credential_account(self, team_id: UUID, *, lock: bool = False) -> dict:
        suffix = " for update" if lock else ""
        row = self.connection.execute(
            f"select a.*,t.name team_name from private.team_login_accounts a join public.teams t on t.id=a.team_id where a.team_id=%s{suffix}",
            (team_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "This team does not have a managed shared login.")
        return row

    def credential_rotated(self, team_id: UUID) -> dict:
        self.require("credentials.write")
        account = self.credential_account(team_id, lock=True)
        self.connection.execute(
            "update private.team_login_accounts set rotated_at=now(),status='active' where team_id=%s", (team_id,),
        )
        self.audit("admin.credentials.rotated", "team", team_id, {"login_id": account["login_id"]})
        return account

    def save_schedule(self, rounds: list[dict], expected_revision: int | None) -> dict:
        self.require("schedule.write")
        current = self.connection.execute(
            "select * from public.competition_schedules where status='draft' order by created_at desc limit 1 for update"
        ).fetchone()
        if current and expected_revision is not None and current["revision"] != expected_revision:
            raise HTTPException(409, "The schedule changed in another admin session.")
        if current:
            schedule = self.connection.execute(
                "update public.competition_schedules set revision=revision+1,updated_at=now() where id=%s returning *",
                (current["id"],),
            ).fetchone()
            self.connection.execute("delete from public.competition_schedule_rounds where schedule_id=%s", (schedule["id"],))
        else:
            schedule = self.connection.execute(
                "insert into public.competition_schedules(created_by) values(%s) returning *", (self.user.id,),
            ).fetchone()
        for item in rounds:
            self.connection.execute(
                "insert into public.competition_schedule_rounds(schedule_id,round_id,allocated_minutes) values(%s,%s,%s)",
                (schedule["id"], item["round_id"], item["allocated_minutes"]),
            )
        self.audit("admin.schedule.saved", "competition_schedule", schedule["id"], {"revision": schedule["revision"]})
        return self.schedule(schedule["id"])

    def schedule(self, schedule_id: UUID | None = None) -> dict:
        if schedule_id:
            row = self.connection.execute("select * from public.competition_schedules where id=%s", (schedule_id,)).fetchone()
        else:
            row = self.connection.execute("select * from public.competition_schedules order by (status='published') desc,created_at desc limit 1").fetchone()
        if not row:
            return {"status": "unconfigured", "total_minutes": 120, "revision": 0, "rounds": []}
        row["rounds"] = self.connection.execute(
            """select sr.round_id,r.sequence,r.title,sr.allocated_minutes from public.competition_schedule_rounds sr
               join public.rounds r on r.id=sr.round_id where sr.schedule_id=%s order by r.sequence""", (row["id"],)
        ).fetchall()
        return row

    def publish_schedule(self, schedule_id: UUID, expected_revision: int) -> dict:
        self.require("schedule.write")
        schedule = self.connection.execute(
            "select * from public.competition_schedules where id=%s for update", (schedule_id,),
        ).fetchone()
        if not schedule or schedule["status"] != "draft":
            raise HTTPException(409, "Only an existing draft schedule can be published.")
        if schedule["revision"] != expected_revision:
            raise HTTPException(409, "The schedule changed in another admin session.")
        self.connection.execute("update public.competition_schedules set status='archived' where status='published'")
        self.connection.execute(
            "update public.competition_schedules set status='published',published_at=now(),updated_at=now() where id=%s", (schedule_id,),
        )
        self.audit("admin.schedule.published", "competition_schedule", schedule_id, {"revision": expected_revision})
        return self.schedule(schedule_id)

    def round_controls(self) -> list[dict]:
        rows = self.connection.execute(
            """select r.id round_id,r.sequence,r.slug,r.title,c.state,c.revision,c.scheduled_start,c.started_at,
                      c.paused_at,c.accumulated_pause_seconds,c.extension_seconds,
                      sr.allocated_minutes,
                      case when c.started_at is null or sr.allocated_minutes is null then null
                           else c.started_at + make_interval(mins=>sr.allocated_minutes)
                              + make_interval(secs=>c.accumulated_pause_seconds+c.extension_seconds) end effective_deadline
               from public.rounds r join public.round_runtime_controls c on c.round_id=r.id
               left join public.competition_schedules s on s.status='published'
               left join public.competition_schedule_rounds sr on sr.schedule_id=s.id and sr.round_id=r.id
               order by r.sequence"""
        ).fetchall()
        return rows

    def _assert_round_ready(self, round_id: UUID) -> None:
        readiness = self.connection.execute(
            """select exists(select 1 from public.competition_schedules where status='published') schedule_ready,
                      exists(select 1 from public.challenges where round_id=%s and published_at<=now()) challenge_ready,
                      exists(select 1 from public.rounds target
                             where target.id=%s and (
                               (target.sequence=1 and exists(
                                 select 1 from public.challenges c
                                 where c.round_id=target.id and c.published_at<=now()))
                               or (target.sequence=2 and exists(
                                 select 1 from public.financial_scenarios fs
                                 join public.competition_content_versions cv on cv.id=fs.id
                                 where fs.round_id=target.id and cv.state='published' and cv.published_at<=now()))
                               or (target.sequence=3 and exists(
                                 select 1 from public.round3_crisis_scenarios cs
                                 join public.competition_content_versions cv on cv.id=cs.id
                                 where cs.round_id=target.id and cv.state='published' and cv.published_at<=now()))
                             )) content_ready""",
            (round_id, round_id),
        ).fetchone()
        missing = [key.removesuffix("_ready") for key, value in readiness.items() if not value]
        if missing:
            raise HTTPException(409, f"Round release blocked; missing: {', '.join(missing)}.")

    def control_round(self, round_id: UUID, action: str, expected_revision: int,
                      reason: str, extension_minutes: int | None) -> dict:
        self.require("rounds.write")
        row = self.connection.execute(
            "select * from public.round_runtime_controls where round_id=%s for update", (round_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "Round control record not found.")
        if row["revision"] != expected_revision:
            raise HTTPException(409, "Round state changed in another admin session.")
        transitions = {
            "schedule": {"locked"}, "open": {"locked", "scheduled"}, "start": {"scheduled", "locked"},
            "pause": {"open"}, "resume": {"paused"}, "lock": {"scheduled", "open", "paused"},
            "close": {"open", "paused"}, "extend": {"open", "paused"},
        }
        if row["state"] not in transitions[action]:
            raise HTTPException(409, f"Cannot {action} a round while it is {row['state']}.")
        if action in {"open", "start"}:
            self._assert_round_ready(round_id)
        now = datetime.now(timezone.utc)
        state = row["state"]
        values = {"state": state, "started_at": row["started_at"], "paused_at": row["paused_at"],
                  "accumulated": row["accumulated_pause_seconds"], "extension": row["extension_seconds"]}
        if action == "schedule": values["state"] = "scheduled"
        elif action in {"open", "start"}:
            values.update(state="open", started_at=row["started_at"] or now, paused_at=None)
        elif action == "pause": values.update(state="paused", paused_at=now)
        elif action == "resume":
            values.update(state="open", paused_at=None,
                          accumulated=row["accumulated_pause_seconds"] + int((now-row["paused_at"]).total_seconds()))
        elif action == "lock": values.update(state="locked", paused_at=None)
        elif action == "close": values.update(state="closed", paused_at=None)
        elif action == "extend": values["extension"] += extension_minutes * 60
        updated = self.connection.execute(
            """update public.round_runtime_controls set state=%s,started_at=%s,paused_at=%s,
                      accumulated_pause_seconds=%s,extension_seconds=%s,revision=revision+1,
                      updated_by=%s,updated_at=now() where round_id=%s returning *""",
            (values["state"], values["started_at"], values["paused_at"], values["accumulated"],
             values["extension"], self.user.id, round_id),
        ).fetchone()
        legacy_status = "open" if values["state"] in {"open", "paused"} else "closed" if values["state"] == "closed" else "locked"
        event_types = {"schedule": "scheduled", "open": "opened", "start": "started",
                       "pause": "paused", "resume": "resumed", "extend": "extended",
                       "lock": "locked", "close": "closed"}
        self.connection.execute(
            "update public.rounds set status=%s,starts_at=coalesce(starts_at,%s) where id=%s",
            (legacy_status, values["started_at"], round_id),
        )
        self.connection.execute(
            """insert into public.round_timer_events(round_id,event_type,previous_revision,new_revision,
                      extension_seconds,actor_user_id,reason)
               values(%s,%s,%s,%s,%s,%s,%s)""",
            (round_id, event_types[action],
             row["revision"], updated["revision"], extension_minutes * 60 if extension_minutes else None, self.user.id, reason),
        )
        self.audit(f"admin.round.{action}", "round", round_id, {"reason": reason, "revision": updated["revision"], "extension_minutes": extension_minutes})
        return next(item for item in self.round_controls() if item["round_id"] == round_id)

    def team_submission_review(self, team_id: UUID) -> dict:
        self.require("submissions.read")
        if self.role == "judge":
            assigned = self.connection.execute(
                "select exists(select 1 from public.judge_assignments where judge_user_id=%s and team_id=%s) allowed",
                (self.user.id, team_id),
            ).fetchone()["allowed"]
            if not assigned:
                raise HTTPException(403, "Judges may review only their assigned teams.")
        team = self.connection.execute("select id,name,status from public.teams where id=%s", (team_id,)).fetchone()
        if not team: raise HTTPException(404, "Team not found.")
        round1 = self.connection.execute(
            """select s.*,c.title question_title,c.configuration question_version,d.name dataset_name,d.version dataset_version
               from public.submissions s join public.challenges c on c.id=s.challenge_id
               join public.rounds r on r.id=c.round_id left join public.datasets d on d.id=c.dataset_id
               where s.team_id=%s and r.sequence=1 order by s.submitted_at""", (team_id,),
        ).fetchall()
        contract = self.connection.execute(
            "select * from public.loan_contracts where team_id=%s order by finalized_at desc limit 1", (team_id,),
        ).fetchone()
        if contract:
            contract["lines"] = self.connection.execute(
                """select l.*,b.key borrower_key,b.name borrower_name from public.loan_contract_lines l
                   join public.financial_borrowers b on b.id=l.borrower_id where l.contract_id=%s order by b.display_order""",
                (contract["id"],),
            ).fetchall()
        session = self.connection.execute(
            "select * from public.round3_game_sessions where team_id=%s order by created_at desc limit 1", (team_id,),
        ).fetchone()
        if session:
            session["history"] = self.connection.execute(
                """select id,receipt_id,entry_type,object_type,object_id,debit,credit,balance_after,logical_turn,metadata,created_at
                   from public.round3_financial_ledger_entries where session_id=%s order by sequence_no""", (session["id"],),
            ).fetchall()
            session["chapters"] = self.connection.execute(
                "select * from public.round3_chapter_results where session_id=%s order by chapter", (session["id"],),
            ).fetchall()
        return {"team": team, "round_1": round1, "round_2": contract, "round_3": session}

    def announce(self, title: str, content: str, round_id: UUID | None) -> dict:
        self.require("announcements.write")
        row = self.connection.execute(
            """insert into public.story_events(round_id,event_type,title,content,status,published_at)
               values(%s,'announcement',%s,%s,'published',now()) returning *""", (round_id,title,content),
        ).fetchone()
        self.audit("admin.announcement.published", "story_event", row["id"], {"round_id": str(round_id) if round_id else None})
        return row

    def audit_events(self, limit: int, offset: int) -> list[dict]:
        self.require("audit.read")
        return self.connection.execute(
            "select * from public.audit_logs order by created_at desc limit %s offset %s", (limit,offset),
        ).fetchall()
