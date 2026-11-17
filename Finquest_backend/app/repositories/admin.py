from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from uuid import UUID

import psycopg
from fastapi import HTTPException
from psycopg.errors import UniqueViolation
from psycopg.types.json import Jsonb

from app.core.security import AuthenticatedUser
from app.repositories.finance import FinanceRepository
from app.services.evaluator import (
    ROUND2_SCORING_VERSION,
    compute_round1_evaluation,
    compute_round2_evaluation,
)
from app.services.round2_ranking import (
    assign_round2_competitive_ranks,
    round2_display_sort_key,
)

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
                      count(*) filter(where status='active')::int active_teams,
                      count(*) filter(where status<>'active')::int inactive_teams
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
            """select 1 sequence,count(distinct s.team_id)::int completed
                 from public.submissions s join public.challenges c on c.id=s.challenge_id
                 join public.rounds r on r.id=c.round_id where r.sequence=1 and s.finalized_at is not null
               union all
               select 2,count(distinct team_id)::int from public.loan_contracts
               union all
               select 3,count(distinct team_id)::int from public.round3_game_sessions
                 where turn_status='finalized'"""
        ).fetchall()
        recent = self.connection.execute(
            """select s.id,s.team_id,t.name team_name,r.sequence round_sequence,ch.title,s.submitted_at
               from public.submissions s join public.teams t on t.id=s.team_id
               join public.challenges ch on ch.id=s.challenge_id join public.rounds r on r.id=ch.round_id
               order by s.submitted_at desc limit 8"""
        ).fetchall()
        counts_dict = dict(counts) if isinstance(counts, dict) else (
            {"total_teams": counts[0], "active_teams": counts[1], "inactive_teams": counts[2]}
            if counts and len(counts) >= 3 else {"total_teams": 0, "active_teams": 0, "inactive_teams": 0}
        )
        roster_dict = dict(roster) if isinstance(roster, dict) else (
            {"total_participants": roster[0]} if roster and len(roster) >= 1 else {"total_participants": 0}
        )
        completion_dict = {}
        for row in (submission_counts or []):
            if isinstance(row, dict):
                completion_dict[str(row["sequence"])] = row["completed"]
            elif len(row) >= 2:
                completion_dict[str(row[0])] = row[1]
        return {**counts_dict, **roster_dict, "rounds": rounds,
                "round_completion": completion_dict,
                "competition_timer": self.competition_timer(),
                "recent_submissions": recent, "server_time": datetime.now(timezone.utc)}

    def teams(self, search: str | None = None, status: str | None = None, limit: int = 50, offset: int = 0) -> list[dict]:
        params: list = []
        clauses = []
        if self.role == "support":
            self.require("teams.read")
        elif self.role == "judge":
            clauses.append("exists(select 1 from public.judge_assignments ja where ja.judge_user_id=%s and ja.team_id=t.id)")
            params.append(self.user.id)
        else:
            self.require("teams.write")
        if search:
            clauses.append("(t.name ilike %s or t.id::text ilike %s or a.login_id ilike %s)")
            term = f"%{search}%"; params.extend([term, term, term])
        if status:
            clauses.append("t.status=%s"); params.append(status)
        where = "where " + " and ".join(clauses) if clauses else ""
        params.extend([limit, offset])
        return self.connection.execute(
            f"""with matched_teams as (
                   select t.id,t.name,t.status,t.created_at,a.login_id,a.status login_status,a.issued_password_enc
                   from public.teams t left join private.team_login_accounts a on a.team_id=t.id
                   {where} order by t.created_at desc limit %s offset %s
                ),
                roster_agg as (
                   select r.team_id,
                          max(r.display_name) filter(where r.designation='captain') captain,
                          max(r.contact_email) filter(where r.designation='captain') captain_email,
                          count(*)::int member_count
                   from public.team_roster r
                   where r.team_id in (select id from matched_teams)
                   group by r.team_id
                ),
                r1_submissions as (
                   select s.team_id,
                          max(s.submitted_at) max_submitted_at,
                          (array_agg(coalesce(er.automated_score, sc.automated_score) order by s.version desc))[1] round_1_score
                   from public.submissions s
                   join public.challenges c on c.id=s.challenge_id
                   join public.rounds r on r.id=c.round_id and r.sequence=1
                   left join public.evaluation_results er on er.submission_id=s.id
                   left join public.scores sc on sc.round_id=r.id and sc.team_id=s.team_id
                   where s.team_id in (select id from matched_teams)
                   group by s.team_id
                ),
                r1_drafts as (
                   select distinct sd.team_id
                   from public.submission_drafts sd
                   join public.challenges c on c.id=sd.challenge_id
                   join public.rounds r on r.id=c.round_id and r.sequence=1
                   where sd.team_id in (select id from matched_teams)
                ),
                r2_contracts as (
                   select distinct lc.team_id
                   from public.loan_contracts lc
                   where lc.team_id in (select id from matched_teams)
                ),
                r3_sessions as (
                   select gs.team_id,
                          max(case when gs.turn_status='finalized' then 1 else 0 end) is_finalized,
                          max(gs.updated_at) max_updated_at
                   from public.round3_game_sessions gs
                   where gs.team_id in (select id from matched_teams)
                   group by gs.team_id
                )
                select mt.id,mt.name,mt.status,mt.created_at,mt.login_id,mt.login_status,mt.issued_password_enc,
                       ros.captain,ros.captain_email,coalesce(ros.member_count,0)::int member_count,
                       case when r1s.team_id is not null then 'submitted'
                            when r1d.team_id is not null then 'in_progress'
                            else 'not_started' end round_1_status,
                       case when r2c.team_id is not null then 'finalized'
                            else 'not_started' end round_2_status,
                       case when r3s.is_finalized=1 then 'completed'
                            when r3s.team_id is not null then 'in_progress'
                            else 'not_started' end round_3_status,
                       r1s.round_1_score,
                       greatest(r1s.max_submitted_at, r3s.max_updated_at, mt.created_at) last_activity_at
                from matched_teams mt
                left join roster_agg ros on ros.team_id=mt.id
                left join r1_submissions r1s on r1s.team_id=mt.id
                left join r1_drafts r1d on r1d.team_id=mt.id
                left join r2_contracts r2c on r2c.team_id=mt.id
                left join r3_sessions r3s on r3s.team_id=mt.id
                order by mt.created_at desc""", params,
        ).fetchall()

    def team_detail(self, team_id: UUID) -> dict:
        self.require("teams.read" if self.role == "support" else "teams.write")
        team = self.connection.execute(
            """select t.id,t.name,t.status,t.created_at,a.login_id,a.status login_status,a.issued_at,a.rotated_at,a.issued_password_enc
               from public.teams t left join private.team_login_accounts a on a.team_id=t.id where t.id=%s""",
            (team_id,),
        ).fetchone()
        if not team:
            raise HTTPException(404, "Team not found.")
        team["members"] = self.connection.execute(
            "select id,display_name,designation,contact_email,created_at from public.team_roster where team_id=%s order by designation,created_at",
            (team_id,),
        ).fetchall()
        return team

    def set_team_status(self, team_id: UUID, status: str, reason: str) -> dict:
        self.require("teams.write")
        with self.connection.transaction():
            current = self.connection.execute("select status from public.teams where id=%s for update", (team_id,)).fetchone()
            if not current:
                raise HTTPException(404, "Team not found.")
            if current["status"] == "archived":
                raise HTTPException(409, "Archived teams cannot be reactivated through routine access controls.")
            row = self.connection.execute(
                "update public.teams set status=%s where id=%s returning id,name,status,created_at", (status, team_id)
            ).fetchone()
            self.connection.execute(
                "update private.team_login_accounts set status=%s where team_id=%s",
                ("active" if status == "active" else "disabled", team_id),
            )
            self.audit("admin.team.status_changed", "team", team_id,
                       {"previous_status": current["status"], "status": status, "reason": reason})
        return row

    def create_team(
        self,
        *,
        name: str,
        login_id: str,
        auth_user_id: UUID,
        members: list[dict],
        issued_password_enc: str | None = None,
    ) -> dict:
        self.require("teams.write")
        try:
            team = self.connection.execute(
                "insert into public.teams(name) values(%s) returning *", (name,)
            ).fetchone()
            self.connection.execute(
                """insert into private.team_login_accounts(team_id,auth_user_id,login_id,issued_by,issued_password_enc)
                   values(%s,%s,%s,%s,%s)
                   on conflict (login_id) do update set
                       team_id = excluded.team_id,
                       auth_user_id = excluded.auth_user_id,
                       issued_by = excluded.issued_by,
                       issued_password_enc = coalesce(excluded.issued_password_enc, private.team_login_accounts.issued_password_enc)""",
                (team["id"], auth_user_id, login_id, self.user.id, issued_password_enc),
            )
            self.connection.execute(
                """insert into public.team_members(team_id,user_id,role)
                   values(%s,%s,'captain')
                   on conflict (team_id,user_id) do nothing""",
                (team["id"], auth_user_id),
            )
            self.connection.execute(
                """insert into public.profiles(user_id,display_name)
                   values(%s,%s)
                   on conflict (user_id) do update set display_name=excluded.display_name""",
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

    def _execute_team_cascade_flush(self, team_id: UUID) -> None:
        tid = str(team_id)
        batch_sql = f"""
            DELETE FROM public.round3_borrower_messages WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_negotiation_turns WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_offers WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_counteroffers WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_decisions WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_agreements WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_scheduled_payments WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_scores WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_questions WHERE session_id IN (SELECT id FROM public.round3_borrower_sessions WHERE team_id = '{tid}');
            DELETE FROM public.round3_borrower_sessions WHERE team_id = '{tid}';
            DELETE FROM public.round3_borrower_assignments WHERE team_id = '{tid}';

            DELETE FROM public.evaluation_jobs WHERE submission_id IN (SELECT id FROM public.submissions WHERE team_id = '{tid}');
            DELETE FROM public.evaluation_results WHERE submission_id IN (SELECT id FROM public.submissions WHERE team_id = '{tid}');
            DELETE FROM public.submission_files WHERE submission_id IN (SELECT id FROM public.submissions WHERE team_id = '{tid}');
            DELETE FROM public.submissions WHERE team_id = '{tid}';

            DELETE FROM public.submission_draft_files WHERE draft_id IN (SELECT id FROM public.submission_drafts WHERE team_id = '{tid}');
            DELETE FROM public.submission_drafts WHERE team_id = '{tid}';

            DELETE FROM public.execution_results WHERE execution_id IN (SELECT id FROM public.execution_jobs WHERE team_id = '{tid}');
            DELETE FROM public.execution_job_datasets WHERE execution_id IN (SELECT id FROM public.execution_jobs WHERE team_id = '{tid}');
            DELETE FROM public.execution_artifacts WHERE team_id = '{tid}';
            DELETE FROM public.execution_jobs WHERE team_id = '{tid}';

            DELETE FROM public.loan_contract_lines WHERE contract_id IN (SELECT id FROM public.loan_contracts WHERE team_id = '{tid}');
            DELETE FROM public.loan_contracts WHERE team_id = '{tid}';

            DELETE FROM public.scores WHERE team_id = '{tid}';
            DELETE FROM public.competition_round_scores WHERE team_id = '{tid}';
            DELETE FROM public.financial_decision_drafts WHERE team_id = '{tid}';
            DELETE FROM public.round2_team_sessions WHERE team_id = '{tid}';
            DELETE FROM public.treasury_audit_progress WHERE team_id = '{tid}';
            DELETE FROM public.treasury_clue_receipts WHERE team_id = '{tid}';
            DELETE FROM public.treasury_hearing_transcripts WHERE team_id = '{tid}';
            DELETE FROM public.treasury_strategies WHERE team_id = '{tid}';
            DELETE FROM public.treasury_tool_receipts WHERE team_id = '{tid}';
            DELETE FROM public.clue_releases WHERE team_id = '{tid}';
            DELETE FROM public.investigation_notes WHERE team_id = '{tid}';
            DELETE FROM public.simulation_states WHERE team_id = '{tid}';
            DELETE FROM public.team_decisions WHERE team_id = '{tid}';
            DELETE FROM public.round3_action_receipts WHERE team_id = '{tid}';
            DELETE FROM public.round3_asset_liquidation_evaluations WHERE team_id = '{tid}';
            DELETE FROM public.round3_asset_sales WHERE team_id = '{tid}';
            DELETE FROM public.round3_chapter_results WHERE team_id = '{tid}';
            DELETE FROM public.round3_financial_baselines WHERE team_id = '{tid}';
            DELETE FROM public.round3_game_sessions WHERE team_id = '{tid}';
            DELETE FROM public.round3_team_asset_states WHERE team_id = '{tid}';
            DELETE FROM public.round3_team_loan_overrides WHERE team_id = '{tid}';
            DELETE FROM public.round3_team_scores WHERE team_id = '{tid}';
        """
        self.connection.execute(batch_sql, prepare=False)

    def flush_team_submissions(self, team_id: UUID) -> dict:
        self.require("teams.write")
        with self.connection.transaction():
            self.connection.execute("SET LOCAL session_replication_role = 'replica'")
            team = self.connection.execute(
                "select id, name from public.teams where id=%s", (team_id,)
            ).fetchone()
            if not team:
                raise HTTPException(404, "Team not found.")

            self._execute_team_cascade_flush(team_id)

            self.audit(
                "admin.team.flushed_submissions",
                "team",
                team_id,
                {"name": team["name"]},
            )
            return {
                "flushed": True,
                "team_id": str(team_id),
                "team_name": team["name"],
                "message": f"Successfully flushed all submissions, drafts, and competition data for {team['name']}.",
            }

    def delete_team(self, team_id: UUID) -> dict:
        self.require("teams.write")
        tid = str(team_id)
        with self.connection.transaction():
            self.connection.execute("SET LOCAL session_replication_role = 'replica'")
            team = self.connection.execute(
                "select id, name from public.teams where id=%s for update", (team_id,)
            ).fetchone()
            if not team:
                raise HTTPException(404, "Team not found.")

            self._execute_team_cascade_flush(team_id)

            cleanup_sql = f"""
                DELETE FROM public.judge_assignments WHERE team_id = '{tid}';
                DELETE FROM public.team_roster WHERE team_id = '{tid}';
                DELETE FROM public.team_members WHERE team_id = '{tid}';
                DELETE FROM private.team_login_accounts WHERE team_id = '{tid}';
                DELETE FROM public.teams WHERE id = '{tid}';
            """
            self.connection.execute(cleanup_sql, prepare=False)

            self.audit(
                "admin.team.deleted",
                "team",
                team_id,
                {"name": team["name"]},
            )
            return {
                "deleted": True,
                "team_id": str(team_id),
                "team_name": team["name"],
                "message": f"Team '{team['name']}' and all associated submissions and data have been permanently deleted.",
            }

    def flush_all_teams(self) -> dict:
        self.require("teams.write")
        with self.connection.transaction():
            self.connection.execute("SET LOCAL session_replication_role = 'replica'")
            teams = self.connection.execute("select id, name from public.teams").fetchall()
            count = len(teams)
            if count > 0:
                flush_all_sql = """
                    DELETE FROM public.round3_borrower_messages;
                    DELETE FROM public.round3_borrower_negotiation_turns;
                    DELETE FROM public.round3_borrower_offers;
                    DELETE FROM public.round3_borrower_counteroffers;
                    DELETE FROM public.round3_borrower_decisions;
                    DELETE FROM public.round3_borrower_agreements;
                    DELETE FROM public.round3_borrower_scheduled_payments;
                    DELETE FROM public.round3_borrower_scores;
                    DELETE FROM public.round3_borrower_questions;
                    DELETE FROM public.round3_borrower_sessions;
                    DELETE FROM public.round3_borrower_assignments;
                    DELETE FROM public.evaluation_jobs;
                    DELETE FROM public.evaluation_results;
                    DELETE FROM public.submission_files;
                    DELETE FROM public.submissions;
                    DELETE FROM public.submission_draft_files;
                    DELETE FROM public.submission_drafts;
                    DELETE FROM public.execution_results;
                    DELETE FROM public.execution_job_datasets;
                    DELETE FROM public.execution_artifacts;
                    DELETE FROM public.execution_jobs;
                    DELETE FROM public.loan_contract_lines;
                    DELETE FROM public.loan_contracts;
                    DELETE FROM public.scores;
                    DELETE FROM public.competition_round_scores;
                    DELETE FROM public.financial_decision_drafts;
                    DELETE FROM public.round2_team_sessions;
                    DELETE FROM public.treasury_audit_progress;
                    DELETE FROM public.treasury_clue_receipts;
                    DELETE FROM public.treasury_hearing_transcripts;
                    DELETE FROM public.treasury_strategies;
                    DELETE FROM public.treasury_tool_receipts;
                    DELETE FROM public.clue_releases;
                    DELETE FROM public.investigation_notes;
                    DELETE FROM public.simulation_states;
                    DELETE FROM public.team_decisions;
                    DELETE FROM public.round3_action_receipts;
                    DELETE FROM public.round3_asset_liquidation_evaluations;
                    DELETE FROM public.round3_asset_sales;
                    DELETE FROM public.round3_chapter_results;
                    DELETE FROM public.round3_financial_baselines;
                    DELETE FROM public.round3_game_sessions;
                    DELETE FROM public.round3_team_asset_states;
                    DELETE FROM public.round3_team_loan_overrides;
                    DELETE FROM public.round3_team_scores;
                    DELETE FROM public.judge_assignments;
                    DELETE FROM public.team_roster;
                    DELETE FROM public.team_members;
                    DELETE FROM private.team_login_accounts;
                    DELETE FROM public.teams;
                """
                self.connection.execute(flush_all_sql, prepare=False)

            self.audit("admin.teams.flushed_all", "teams", None, {"flushed_count": count})
            return {
                "flushed_count": count,
                "message": f"Successfully deleted all {count} teams and wiped all submissions across the competition.",
            }

            self.audit("admin.teams.flushed_all", "teams", None, {"flushed_count": count})
            return {
                "flushed_count": count,
                "message": f"Successfully deleted {count} teams and permanently flushed all submissions, evidence, and scores.",
            }

    def credential_account(self, team_id: UUID, *, lock: bool = False) -> dict:
        suffix = " for update" if lock else ""
        row = self.connection.execute(
            f"select a.*,t.name team_name from private.team_login_accounts a join public.teams t on t.id=a.team_id where a.team_id=%s{suffix}",
            (team_id,),
        ).fetchone()
        if not row:
            raise HTTPException(404, "This team does not have a managed shared login.")
        return row

    def credential_rotated(self, team_id: UUID, issued_password_enc: str | None = None) -> dict:
        self.require("credentials.write")
        account = self.credential_account(team_id, lock=True)
        self.connection.execute(
            "update private.team_login_accounts set rotated_at=now(),status='active',issued_password_enc=coalesce(%s,issued_password_enc) where team_id=%s",
            (issued_password_enc, team_id),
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
            "unlock": {"closed"}, "close": {"open", "paused"}, "extend": {"open", "paused"},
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
            allocated = self.connection.execute(
                "select allocated_minutes from public.competition_schedule_rounds where round_id=%s", (round_id,)
            ).fetchone()
            alloc_mins = allocated["allocated_minutes"] if allocated and allocated["allocated_minutes"] else 50
            total_window_secs = (alloc_mins * 60) + row["extension_seconds"] + row["accumulated_pause_seconds"]
            is_expired = bool(row["started_at"] and (row["started_at"] + timedelta(seconds=total_window_secs) <= now))
            if not row["started_at"] or is_expired:
                values.update(state="open", started_at=now, paused_at=None, accumulated=0, extension=0)
            else:
                values.update(state="open", started_at=row["started_at"], paused_at=None)
        elif action == "pause": values.update(state="paused", paused_at=now)
        elif action == "resume":
            values.update(state="open", paused_at=None,
                          accumulated=row["accumulated_pause_seconds"] + int((now-row["paused_at"]).total_seconds()))
        elif action == "lock": values.update(state="locked", paused_at=None)
        elif action == "unlock":
            # Reopening is deliberately two-step (closed -> locked -> open). Reset
            # only the timer window; immutable submissions and prior timer events remain.
            values.update(state="locked", started_at=None, paused_at=None, accumulated=0, extension=0)
        elif action == "close": values.update(state="closed", paused_at=None)
        elif action == "extend":
            allocated = self.connection.execute(
                "select allocated_minutes from public.competition_schedule_rounds where round_id=%s", (round_id,)
            ).fetchone()
            alloc_mins = allocated["allocated_minutes"] if allocated and allocated["allocated_minutes"] else 50
            total_window_secs = (alloc_mins * 60) + row["extension_seconds"] + row["accumulated_pause_seconds"]
            if row["started_at"] and (row["started_at"] + timedelta(seconds=total_window_secs) < now):
                past_deficit = int((now - (row["started_at"] + timedelta(seconds=total_window_secs))).total_seconds())
                values["extension"] += past_deficit + (extension_minutes * 60)
            else:
                values["extension"] += extension_minutes * 60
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
                       "lock": "locked", "unlock": "unlocked", "close": "closed"}
        current_control = next(item for item in self.round_controls() if item["round_id"] == round_id)
        legacy_deadline = None if values["state"] in {"locked", "paused"} else current_control["effective_deadline"]
        self.connection.execute(
            "update public.rounds set status=%s,starts_at=%s,ends_at=%s where id=%s",
            (legacy_status, values["started_at"], legacy_deadline, round_id),
        )
        self.connection.execute(
            """insert into public.round_timer_events(round_id,event_type,previous_revision,new_revision,
                      extension_seconds,actor_user_id,reason)
               values(%s,%s,%s,%s,%s,%s,%s)""",
            (round_id, event_types[action],
             row["revision"], updated["revision"], extension_minutes * 60 if extension_minutes else None, self.user.id, reason),
        )
        self.audit(f"admin.round.{action}", "round", round_id, {"reason": reason, "revision": updated["revision"], "extension_minutes": extension_minutes})
        from app.repositories.competition import invalidate_timers_cache
        invalidate_timers_cache()
        return next(item for item in self.round_controls() if item["round_id"] == round_id)

    def _compute_global_deadline(
        self,
        started_at: datetime | None,
        duration_minutes: int,
        accumulated_pause_seconds: int,
        extension_seconds: int,
    ) -> datetime | None:
        if started_at is None:
            return None
        total_secs = (duration_minutes * 60) + int(accumulated_pause_seconds or 0) + int(extension_seconds or 0)
        return started_at + timedelta(seconds=total_secs)

    def competition_timer(self, duration_minutes: int = 120) -> dict:
        now = datetime.now(timezone.utc)
        rows = self.connection.execute(
            """select r.id as round_id, r.sequence, r.slug, r.title, r.status as round_status,
                      r.starts_at, r.ends_at,
                      c.state, c.revision, c.started_at, c.paused_at,
                      c.accumulated_pause_seconds, c.extension_seconds, c.updated_at
               from public.rounds r
               join public.round_runtime_controls c on c.round_id = r.id
               order by r.sequence"""
        ).fetchall()
        if not rows:
            return {
                "state": "locked",
                "total_duration_minutes": duration_minutes,
                "started_at": None,
                "paused_at": None,
                "accumulated_pause_seconds": 0,
                "extension_seconds": 0,
                "effective_deadline": None,
                "remaining_seconds": duration_minutes * 60,
                "active_round_sequence": 1,
                "active_round_id": None,
                "active_round_title": "Round 1",
                "revision": 1,
                "server_time": now,
                "rounds": [],
            }

        open_row = next((r for r in rows if r["state"] == "open"), None)
        paused_row = next((r for r in rows if r["state"] == "paused"), None)
        locked_active = next((r for r in rows if r["state"] == "locked" and r["paused_at"] is not None), None)
        started_any = next((r for r in rows if r["started_at"] is not None), None)

        anchor = open_row or paused_row or locked_active or started_any or rows[0]
        if open_row:
            global_state = "open"
        elif paused_row:
            global_state = "paused"
        elif all(r["state"] == "closed" for r in rows):
            global_state = "closed"
        else:
            global_state = "locked"

        started_at = anchor["started_at"]
        paused_at = anchor["paused_at"]
        accumulated = int(anchor["accumulated_pause_seconds"] or 0)
        extension = int(anchor["extension_seconds"] or 0)
        effective_deadline = self._compute_global_deadline(started_at, duration_minutes, accumulated, extension)

        if started_at is None:
            remaining_seconds = (duration_minutes * 60) + extension
        elif global_state in {"paused", "locked"} and paused_at is not None and effective_deadline is not None:
            remaining_seconds = max(0, int((effective_deadline - paused_at).total_seconds()))
        elif effective_deadline is not None:
            remaining_seconds = max(0, int((effective_deadline - now).total_seconds()))
            if global_state == "open" and remaining_seconds == 0:
                global_state = "closed"
        else:
            remaining_seconds = duration_minutes * 60

        revision = max(int(r["revision"] or 1) for r in rows)
        return {
            "state": global_state,
            "total_duration_minutes": duration_minutes,
            "started_at": started_at,
            "paused_at": paused_at,
            "accumulated_pause_seconds": accumulated,
            "extension_seconds": extension,
            "effective_deadline": effective_deadline,
            "remaining_seconds": remaining_seconds,
            "active_round_sequence": int(anchor["sequence"]),
            "active_round_id": anchor["round_id"],
            "active_round_title": anchor["title"],
            "revision": revision,
            "server_time": now,
            "rounds": [
                {
                    "round_id": r["round_id"],
                    "sequence": r["sequence"],
                    "slug": r["slug"],
                    "title": r["title"],
                    "state": r["state"],
                    "is_active": r["round_id"] == anchor["round_id"] and global_state in {"open", "paused"},
                    "revision": r["revision"],
                    "effective_deadline": effective_deadline if r["state"] in {"open", "paused"} else None,
                }
                for r in rows
            ],
        }

    def _sync_round2_session_deadlines(self, effective_deadline: datetime | None) -> None:
        # Round 2 session deadlines are immutable per schema trigger
        # (private.reject_round2_session_identity_change). Global timer governs competition state.
        pass

    def control_competition_timer(
        self,
        action: str,
        reason: str,
        expected_revision: int | None = None,
        extension_minutes: int | None = None,
        duration_minutes: int = 120,
    ) -> dict:
        self.require("rounds.write")
        rows = self.connection.execute(
            """select r.id as round_id, r.sequence, r.title, c.*
               from public.rounds r
               join public.round_runtime_controls c on c.round_id = r.id
               order by r.sequence
               for update of c"""
        ).fetchall()
        if not rows:
            raise HTTPException(404, "Competition rounds are not configured.")

        current = self.competition_timer(duration_minutes=duration_minutes)
        if duration_minutes == 120 and current.get("active_round_id"):
            try:
                sched_row = self.connection.execute(
                    """select sr.allocated_minutes
                       from public.competition_schedule_rounds sr
                       join public.competition_schedules s on s.id = sr.schedule_id
                       where s.status = 'published' and sr.round_id = %s
                       order by s.published_at desc nulls last, s.updated_at desc nulls last
                       limit 1""",
                    (current["active_round_id"],),
                ).fetchone()
                if sched_row and sched_row.get("allocated_minutes"):
                    duration_minutes = int(sched_row["allocated_minutes"])
                    current = self.competition_timer(duration_minutes=duration_minutes)
            except Exception:
                pass
        if expected_revision is not None and expected_revision > 0 and expected_revision != current["revision"]:
            raise HTTPException(409, "Competition timer changed in another admin session. Refresh and retry.")

        now = datetime.now(timezone.utc)
        active_seq = current["active_round_sequence"] or 1
        started_at: datetime | None = current["started_at"]
        paused_at: datetime | None = current["paused_at"]
        accumulated = int(current["accumulated_pause_seconds"] or 0)
        extension = int(current["extension_seconds"] or 0)
        current_state = current["state"]

        if action == "start":
            deadline = self._compute_global_deadline(started_at, duration_minutes, accumulated, extension)
            is_expired = bool(deadline and deadline <= now)
            if started_at is None or is_expired or current_state == "closed":
                started_at = now
                paused_at = None
                accumulated = 0
                extension = 0
            elif paused_at is not None:
                accumulated += max(0, int((now - paused_at).total_seconds()))
                paused_at = None
            next_global_state = "open"
        elif action == "pause":
            if current_state != "open":
                raise HTTPException(409, f"Cannot pause timer while competition is {current_state}.")
            paused_at = now
            next_global_state = "paused"
        elif action == "resume":
            if current_state not in {"paused", "locked"}:
                raise HTTPException(409, f"Cannot resume timer while competition is {current_state}.")
            if started_at is None:
                started_at = now
                paused_at = None
            elif paused_at is not None:
                accumulated += max(0, int((now - paused_at).total_seconds()))
                paused_at = None
            next_global_state = "open"
        elif action == "extend":
            if extension_minutes is None or extension_minutes <= 0:
                raise HTTPException(422, "extension_minutes must be positive.")
            if started_at is None:
                extension += extension_minutes * 60
                next_global_state = current_state
            else:
                deadline = self._compute_global_deadline(started_at, duration_minutes, accumulated, extension)
                if deadline and deadline < now and paused_at is None:
                    deficit = int((now - deadline).total_seconds())
                    extension += deficit + (extension_minutes * 60)
                else:
                    extension += extension_minutes * 60
                next_global_state = "open" if current_state == "closed" else current_state
        elif action == "lock":
            if current_state == "open":
                paused_at = now
            next_global_state = "locked"
        elif action == "unlock":
            if current_state == "closed":
                started_at = now
                paused_at = None
                accumulated = 0
                extension = 0
                next_global_state = "open"
            else:
                if started_at is None:
                    started_at = now
                    paused_at = None
                elif paused_at is not None:
                    accumulated += max(0, int((now - paused_at).total_seconds()))
                    paused_at = None
                next_global_state = "open"
        elif action == "close":
            paused_at = None
            next_global_state = "closed"
        else:
            raise HTTPException(422, f"Unsupported timer action: {action}")

        effective_deadline = self._compute_global_deadline(started_at, duration_minutes, accumulated, extension)
        event_map = {
            "start": "started",
            "pause": "paused",
            "resume": "resumed",
            "extend": "extended",
            "lock": "locked",
            "unlock": "unlocked",
            "close": "closed",
        }

        target_round = rows[0]
        for row in rows:
            is_active_round = row["round_id"] == target_round["round_id"]
            if next_global_state == "closed":
                row_state = "closed"
                legacy_status = "closed"
                row_paused = None
                row_deadline = effective_deadline
            elif next_global_state == "locked":
                row_state = "locked"
                legacy_status = "locked"
                row_paused = paused_at
                row_deadline = None
            elif next_global_state == "paused":
                row_state = "paused"
                legacy_status = "open"
                row_paused = paused_at
                row_deadline = None
            else:
                row_state = "open"
                legacy_status = "open"
                row_paused = None
                row_deadline = effective_deadline

            updated_ctrl = self.connection.execute(
                """update public.round_runtime_controls
                   set state = %s,
                       started_at = %s,
                       paused_at = %s,
                       accumulated_pause_seconds = %s,
                       extension_seconds = %s,
                       revision = revision + 1,
                       updated_by = %s,
                       updated_at = now()
                   where round_id = %s
                   returning revision""",
                (row_state, started_at, row_paused, accumulated, extension, self.user.id, row["round_id"]),
            ).fetchone()
            self.connection.execute(
                "update public.rounds set status = %s, starts_at = %s, ends_at = %s where id = %s",
                (legacy_status, started_at, row_deadline, row["round_id"]),
            )
            if is_active_round:
                self.connection.execute(
                    """insert into public.round_timer_events
                       (round_id, event_type, previous_revision, new_revision, extension_seconds, actor_user_id, reason, metadata)
                       values (%s, %s, %s, %s, %s, %s, %s, %s)""",
                    (
                        row["round_id"],
                        event_map[action],
                        row["revision"],
                        updated_ctrl["revision"],
                        extension_minutes * 60 if extension_minutes else None,
                        self.user.id,
                        reason,
                        Jsonb({"global_timer": True, "active_round_sequence": active_seq, "duration_minutes": duration_minutes}),
                    ),
                )

        self._sync_round2_session_deadlines(effective_deadline)
        from app.repositories.competition import invalidate_timers_cache
        invalidate_timers_cache()
        self.audit(
            f"admin.competition_timer.{action}",
            "competition_timer",
            target_round["round_id"],
            {
                "reason": reason,
                "active_round_sequence": active_seq,
                "extension_minutes": extension_minutes,
                "effective_deadline": effective_deadline.isoformat() if effective_deadline else None,
            },
        )
        return self.competition_timer(duration_minutes=duration_minutes)

    def switch_active_round(
        self,
        round_sequence: int,
        reason: str = "Quick round switch by administrator",
        duration_minutes: int = 120,
    ) -> dict:
        self.require("rounds.write")
        rows = self.connection.execute(
            """select r.id as round_id, r.sequence, r.title, c.*
               from public.rounds r
               join public.round_runtime_controls c on c.round_id = r.id
               order by r.sequence
               for update of c"""
        ).fetchall()
        target = next((r for r in rows if r["sequence"] == round_sequence), None)
        if not target:
            raise HTTPException(404, f"Round {round_sequence} not found.")

        current = self.competition_timer(duration_minutes=duration_minutes)
        now = datetime.now(timezone.utc)
        started_at: datetime | None = current["started_at"]
        paused_at: datetime | None = current["paused_at"]
        accumulated = int(current["accumulated_pause_seconds"] or 0)
        extension = int(current["extension_seconds"] or 0)
        global_state = current["state"]

        if started_at is None or global_state == "closed":
            started_at = now
            paused_at = None
            accumulated = 0 if global_state == "closed" else accumulated
            extension = 0 if global_state == "closed" else extension
            target_state = "open"
        elif global_state == "paused":
            target_state = "paused"
        elif global_state == "locked":
            target_state = "locked"
            paused_at = paused_at or now
        else:
            target_state = "open"

        effective_deadline = self._compute_global_deadline(started_at, duration_minutes, accumulated, extension)

        for row in rows:
            is_target = row["round_id"] == target["round_id"]
            if is_target:
                row_state = target_state
                legacy_status = "open" if target_state in {"open", "paused"} else "locked"
                row_paused = paused_at if target_state in {"paused", "locked"} else None
                row_deadline = effective_deadline if target_state == "open" else None
            else:
                row_state = "locked"
                legacy_status = "locked"
                row_paused = None
                row_deadline = None

            updated_ctrl = self.connection.execute(
                """update public.round_runtime_controls
                   set state = %s,
                       started_at = %s,
                       paused_at = %s,
                       accumulated_pause_seconds = %s,
                       extension_seconds = %s,
                       revision = revision + 1,
                       updated_by = %s,
                       updated_at = now()
                   where round_id = %s
                   returning revision""",
                (row_state, started_at, row_paused, accumulated, extension, self.user.id, row["round_id"]),
            ).fetchone()
            self.connection.execute(
                "update public.rounds set status = %s, starts_at = %s, ends_at = %s where id = %s",
                (legacy_status, started_at if is_target else None, row_deadline, row["round_id"]),
            )
            if is_target:
                event_type = "opened" if target_state == "open" else "paused" if target_state == "paused" else "locked"
                self.connection.execute(
                    """insert into public.round_timer_events
                       (round_id, event_type, previous_revision, new_revision, extension_seconds, actor_user_id, reason, metadata)
                       values (%s, %s, %s, %s, null, %s, %s, %s)""",
                    (
                        row["round_id"],
                        event_type,
                        row["revision"],
                        updated_ctrl["revision"],
                        self.user.id,
                        reason,
                        Jsonb({"global_timer": True, "switched_to_round": round_sequence}),
                    ),
                )

        if round_sequence == 2:
            self._sync_round2_session_deadlines(effective_deadline)

        self.audit(
            "admin.round.quick_switched",
            "round",
            target["round_id"],
            {
                "round_sequence": round_sequence,
                "reason": reason,
                "effective_deadline": effective_deadline.isoformat() if effective_deadline else None,
            },
        )
        return self.competition_timer(duration_minutes=duration_minutes)

    def leaderboard(self) -> dict:
        if self.role == "support":
            self.require("monitor.read")
        else:
            self.require("submissions.read")

        reg = self.connection.execute(
            """select to_regclass('public.round3_team_scores') as r3_scores,
                      to_regclass('public.competition_round_scores') as comp_scores,
                      to_regclass('private.round2_contract_evaluations') as r2_evals"""
        ).fetchone() or {}
        has_r3_scores = bool(reg.get("r3_scores"))
        has_comp_scores = bool(reg.get("comp_scores"))
        has_r2_evals = bool(reg.get("r2_evals"))

        r3_cte = (
            "select team_id, round3_score::numeric as r3_pts, round3_complete from public.round3_team_scores"
            if has_r3_scores
            else "select null::uuid as team_id, null::numeric as r3_pts, false as round3_complete where false"
        )
        comp_cte = (
            "select team_id, round_number, points::numeric as pts, is_placeholder from public.competition_round_scores"
            if has_comp_scores
            else "select null::uuid as team_id, null::int as round_number, null::numeric as pts, true as is_placeholder where false"
        )
        r2_eval_join = (
            "left join private.round2_contract_evaluations r2e on r2e.contract_id = lc.id"
            if has_r2_evals
            else "left join (select null::uuid as contract_id, null::jsonb as compliance_evaluation, null::jsonb as scoring_evaluation) r2e on false"
        )

        rows = self.connection.execute(
            f"""with r3_unified as ({r3_cte}),
                comp_pts as ({comp_cte}),
                official_scores as (
                    select sc.team_id, r.sequence,
                           coalesce(sc.total_score, sc.automated_score)::numeric as score_val
                    from public.scores sc
                    join public.rounds r on r.id = sc.round_id
                ),
                r1_latest as (
                    select distinct on (s.team_id)
                           s.team_id, s.id as submission_id, s.structured_answer, s.code,
                           er.automated_score::numeric as eval_score,
                           coalesce((select jsonb_agg(jsonb_build_object(
                                         'original_filename', sf.original_filename,
                                         'size_bytes', sf.size_bytes
                                     ))
                                     from public.submission_files sf where sf.submission_id = s.id), '[]'::jsonb) as files
                    from public.submissions s
                    join public.challenges c on c.id = s.challenge_id
                    join public.rounds r on r.id = c.round_id and r.sequence = 1
                    left join public.evaluation_results er on er.submission_id = s.id
                    order by s.team_id, s.version desc
                ),
                r1_draft as (
                    select distinct sd.team_id
                    from public.submission_drafts sd
                    join public.challenges c on c.id = sd.challenge_id
                    join public.rounds r on r.id = c.round_id and r.sequence = 1
                ),
                r2_latest as (
                    select distinct on (lc.team_id)
                           lc.team_id, lc.id as contract_id, lc.treasury_amount, lc.total_allocated,
                           lc.remaining_treasury, lc.portfolio_evaluation,
                           r2e.compliance_evaluation, r2e.scoring_evaluation
                    from public.loan_contracts lc
                    {r2_eval_join}
                    order by lc.team_id, lc.finalized_at desc
                ),
                r3_session as (
                    select gs.team_id,
                           max(case when gs.turn_status = 'finalized' then 1 else 0 end) as is_finalized
                    from public.round3_game_sessions gs
                    group by gs.team_id
                )
                select t.id as team_id,
                       t.name as team_name,
                       t.status,
                       a.login_id,
                       sc1.score_val as r1_official_score,
                       c1.pts as r1_comp_score,
                       c1.is_placeholder as r1_is_placeholder,
                       r1.eval_score as r1_eval_score,
                       r1.structured_answer as r1_structured,
                       r1.code as r1_code,
                       r1.files as r1_files,
                       r1.submission_id as r1_sub_id,
                       (r1d.team_id is not null) as r1_has_draft,
                       sc2.score_val as r2_official_score,
                       c2.pts as r2_comp_score,
                       c2.is_placeholder as r2_is_placeholder,
                       r2.contract_id as r2_contract_id,
                       r2.treasury_amount as r2_treasury,
                       r2.total_allocated as r2_allocated,
                       r2.remaining_treasury as r2_remaining,
                       r2.portfolio_evaluation as r2_portfolio,
                       r2.compliance_evaluation as r2_compliance,
                       r2.scoring_evaluation as r2_scoring,
                       sc3.score_val as r3_official_score,
                       r3u.r3_pts as r3_unified_score,
                       r3u.round3_complete as r3_unified_complete,
                       r3s.is_finalized as r3_is_finalized,
                       (r3s.team_id is not null) as r3_has_session
                from public.teams t
                left join private.team_login_accounts a on a.team_id = t.id
                left join official_scores sc1 on sc1.team_id = t.id and sc1.sequence = 1
                left join comp_pts c1 on c1.team_id = t.id and c1.round_number = 1
                left join r1_latest r1 on r1.team_id = t.id
                left join r1_draft r1d on r1d.team_id = t.id
                left join official_scores sc2 on sc2.team_id = t.id and sc2.sequence = 2
                left join comp_pts c2 on c2.team_id = t.id and c2.round_number = 2
                left join r2_latest r2 on r2.team_id = t.id
                left join official_scores sc3 on sc3.team_id = t.id and sc3.sequence = 3
                left join r3_unified r3u on r3u.team_id = t.id
                left join r3_session r3s on r3s.team_id = t.id
                where t.status <> 'archived'"""
        ).fetchall()

        entries: list[dict] = []
        for row in rows:
            r1_score: float | None = None
            if row["r1_official_score"] is not None:
                r1_score = round(float(row["r1_official_score"]), 2)
            elif row["r1_eval_score"] is not None:
                r1_score = round(float(row["r1_eval_score"]), 2)
            elif row["r1_sub_id"] is not None:
                computed_r1, _ = compute_round1_evaluation(
                    row["r1_structured"] or {}, row["r1_code"], row["r1_files"] or [],
                    remaining_seconds=0.0,
                )
                r1_score = round(float(computed_r1), 2)
            elif row["r1_comp_score"] is not None and not row["r1_is_placeholder"]:
                r1_score = round(float(row["r1_comp_score"]), 2)

            r1_status = (
                "submitted"
                if row["r1_sub_id"] is not None or r1_score is not None
                else "in_progress"
                if row["r1_has_draft"]
                else "not_started"
            )

            r2_score: float | None = None
            r2_score_exact = None
            if row["r2_official_score"] is not None:
                r2_score = round(float(row["r2_official_score"]), 2)
                r2_score_exact = row["r2_official_score"]
            elif row["r2_comp_score"] is not None and not row["r2_is_placeholder"]:
                r2_score = round(float(row["r2_comp_score"]), 2)
                r2_score_exact = row["r2_comp_score"]
            elif row["r2_contract_id"] is not None:
                computed_r2, _ = compute_round2_evaluation(
                    portfolio_evaluation=row["r2_portfolio"] if isinstance(row["r2_portfolio"], dict) else None,
                    compliance_evaluation=row["r2_compliance"] if isinstance(row["r2_compliance"], dict) else None,
                    treasury_amount=row["r2_treasury"],
                    total_allocated=row["r2_allocated"],
                    remaining_treasury=row["r2_remaining"],
                    benchmark_evaluation=(
                        row["r2_scoring"].get("benchmark_evaluation")
                        if isinstance(row["r2_scoring"], dict) else None
                    ),
                )
                r2_score = round(float(computed_r2), 2)
                r2_score_exact = str(computed_r2)

            r2_portfolio = row["r2_portfolio"] if isinstance(row["r2_portfolio"], dict) else {}
            r2_scoring = row["r2_scoring"] if isinstance(row["r2_scoring"], dict) else {}

            r2_status = "finalized" if row["r2_contract_id"] is not None or r2_score is not None else "not_started"

            r3_score: float | None = None
            if row["r3_official_score"] is not None:
                r3_score = round(float(row["r3_official_score"]), 2)
            elif row["r3_unified_score"] is not None:
                r3_score = round(float(row["r3_unified_score"]), 2)

            r3_status = (
                "completed"
                if row["r3_is_finalized"] == 1 or row["r3_unified_complete"]
                else "in_progress"
                if row["r3_has_session"] or r3_score is not None
                else "not_started"
            )

            scored_values = [val for val in (r1_score, r2_score, r3_score) if val is not None]
            total_score = round(sum(scored_values), 2)
            entries.append({
                "team_id": row["team_id"],
                "team_name": row["team_name"],
                "login_id": row["login_id"],
                "status": row["status"],
                "round_1_score": r1_score,
                "round_2_score": r2_score,
                "_round_2_score_exact": r2_score_exact,
                "round_2_expected_net_profit": r2_portfolio.get("total_expected_net_profit"),
                "round_2_total_ecl": r2_portfolio.get("total_ecl"),
                "round_2_remaining_treasury": r2_portfolio.get("remaining_treasury", row["r2_remaining"]),
                "round_2_scoring_version": r2_scoring.get("scoring_version"),
                "round_3_score": r3_score,
                "round_1_status": r1_status,
                "round_2_status": r2_status,
                "round_3_status": r3_status,
                "total_score": total_score,
                "completed_rounds": len(scored_values),
            })

        assign_round2_competitive_ranks(entries)
        import re

        def natural_team_key(item: dict) -> list:
            """Sort key that extracts natural numbers from login_id and team name."""
            login = str(item.get("login_id") or "")
            name = str(item.get("team_name") or "")
            nums = re.findall(r"\d+", f"{login} {name}")
            first_num = int(nums[0]) if nums else 999999
            return [first_num, name.lower().strip(), login.lower().strip()]

        entries.sort(
            key=lambda item: (
                -float(item["total_score"] or 0.0),
                -int(item["completed_rounds"] or 0),
                -(float(item["round_3_score"]) if item["round_3_score"] is not None else -1.0),
                -(float(item["round_2_score"]) if item["round_2_score"] is not None else -1.0),
                -(float(item["round_1_score"]) if item["round_1_score"] is not None else -1.0),
                natural_team_key(item),
                str(item["team_id"]),
            )
        )
        for idx, item in enumerate(entries, start=1):
            item["rank"] = idx
            item.pop("_round_2_score_exact", None)

        latest = self.connection.execute(
            "select id,status,created_at,published_at from public.results_publications order by created_at desc limit 1"
        ).fetchone()
        return {
            "leaderboard": entries,
            "latest_publication": latest,
            "server_time": datetime.now(timezone.utc),
        }

    def reconcile_round2_scores(self, *, apply: bool = False) -> dict:
        """Detect and optionally recover missing current-version Round 2 scores."""
        self.require("results.write")
        reg = self.connection.execute(
            "select to_regclass('public.competition_round_scores') as comp_scores"
        ).fetchone() or {}
        has_comp_scores = bool(reg.get("comp_scores"))
        comp_join = (
            "left join public.competition_round_scores crs on crs.team_id=latest.team_id and crs.round_number=2"
            if has_comp_scores else
            "left join (select null::uuid team_id, null::numeric points, true is_placeholder, null::text notes) crs on false"
        )
        rows = self.connection.execute(
            f"""with latest as (
                    select distinct on (lc.team_id,fs.round_id)
                           lc.id contract_id,lc.team_id,lc.portfolio_evaluation,
                           lc.treasury_amount,lc.total_allocated,lc.remaining_treasury,
                           fs.round_id,r2e.compliance_evaluation,r2e.scoring_evaluation
                    from public.loan_contracts lc
                    join public.financial_scenarios fs on fs.id=lc.scenario_id
                    left join private.round2_contract_evaluations r2e on r2e.contract_id=lc.id
                    order by lc.team_id,fs.round_id,lc.finalized_at desc,lc.id
                )
                select latest.*,s.automated_score,s.total_score,
                       crs.points competition_points,crs.is_placeholder,crs.notes competition_notes
                from latest
                left join public.scores s on s.team_id=latest.team_id and s.round_id=latest.round_id
                {comp_join}
                order by latest.team_id"""
        ).fetchall()
        publication = self.connection.execute(
            "select exists(select 1 from public.results_publications where status='published') as published"
        ).fetchone() or {}
        results_published = bool(publication.get("published"))

        required_breakdown = {
            "scoring_version", "benchmark_accuracy_points", "financial_return_points",
            "compliance_classification_points", "restricted_funding_penalty",
        }
        items: list[dict] = []
        complete = missing = recovered = pending = failed = manual_review = 0
        finance = FinanceRepository(self.connection, self.user)

        def number(value):
            try:
                return Decimal(str(value)) if value is not None else None
            except (InvalidOperation, TypeError, ValueError):
                return None

        for row in rows:
            scoring = row.get("scoring_evaluation") if isinstance(row.get("scoring_evaluation"), dict) else {}
            breakdown = scoring.get("score_breakdown") if isinstance(scoring.get("score_breakdown"), dict) else {}
            version = scoring.get("scoring_version")
            reasons: list[str] = []
            if not has_comp_scores:
                reasons.append("competition_score_table_unavailable")
            if version != ROUND2_SCORING_VERSION:
                reasons.append("incompatible_or_missing_scoring_version")
            if not required_breakdown.issubset(breakdown):
                reasons.append("incomplete_score_metadata")
            elif breakdown.get("scoring_version") != version:
                reasons.append("inconsistent_score_metadata_version")
            expected = number(scoring.get("final_score"))
            if expected is None:
                reasons.append("missing_authoritative_final_score")

            public_value = number(row.get("total_score"))
            if public_value is None:
                public_value = number(row.get("automated_score"))
            competition_value = (
                number(row.get("competition_points"))
                if not row.get("is_placeholder") else None
            )
            public_missing = public_value is None
            competition_missing = has_comp_scores and competition_value is None
            if public_missing or competition_missing:
                missing += 1
            if expected is not None and public_value is not None and public_value != expected:
                reasons.append("public_score_differs_from_stored_evaluation")
            if expected is not None and competition_value is not None and competition_value != expected:
                reasons.append("competition_score_differs_from_stored_evaluation")
            notes = str(row.get("competition_notes") or "")
            if competition_value is not None and ROUND2_SCORING_VERSION not in notes:
                reasons.append("competition_score_version_metadata_missing")

            status = "complete"
            if reasons:
                status = "manual_review"
                manual_review += 1
                pending += 1
            elif not public_missing and not competition_missing:
                complete += 1
            elif results_published:
                status = "blocked_published_results"
                pending += 1
            elif not apply:
                status = "would_recover"
                pending += 1
            else:
                computed, _ = compute_round2_evaluation(
                    portfolio_evaluation=row.get("portfolio_evaluation"),
                    compliance_evaluation=row.get("compliance_evaluation"),
                    treasury_amount=row.get("treasury_amount"),
                    total_allocated=row.get("total_allocated"),
                    remaining_treasury=row.get("remaining_treasury"),
                    benchmark_evaluation=scoring.get("benchmark_evaluation"),
                )
                if number(computed) != expected:
                    status = "manual_review"
                    reasons.append("stored_evaluation_does_not_match_current_ruleset")
                    manual_review += 1
                    pending += 1
                else:
                    result = finance._persist_round2_score(
                        team_id=row["team_id"], round_id=row["round_id"],
                        portfolio_evaluation=row.get("portfolio_evaluation"),
                        compliance_evaluation=row.get("compliance_evaluation"),
                        treasury_amount=row.get("treasury_amount"),
                        total_allocated=row.get("total_allocated"),
                        remaining_treasury=row.get("remaining_treasury"),
                        benchmark_evaluation=scoring.get("benchmark_evaluation"),
                        persist_public_score=public_missing,
                        persist_competition_score=competition_missing,
                    )
                    if result["status"] == "saved":
                        status = "recovered"
                        recovered += 1
                    else:
                        status = "failed"
                        failed += 1
                        pending += 1
            items.append({
                "contract_id": row["contract_id"],
                "team_id": row["team_id"],
                "scoring_version": version,
                "status": status,
                "missing_scores_row": public_missing,
                "missing_competition_round_scores_row": competition_missing,
                "reasons": reasons,
            })

        summary = {
            "mode": "apply" if apply else "dry_run",
            "results_published": results_published,
            "finalized_round2_contracts_checked": len(rows),
            "scores_complete": complete,
            "missing_score_records": missing,
            "successfully_recovered": recovered,
            "still_pending": pending,
            "failed": failed,
            "manual_review": manual_review,
            "items": items,
        }
        if apply:
            self.audit(
                "admin.round2_scores.reconciled", "round2_scores", None,
                {key: value for key, value in summary.items() if key != "items"},
            )
        return summary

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
            """select s.id,s.challenge_id,s.submission_type,s.code,s.structured_answer,s.version,s.status,
                      s.submitted_at,s.finalized_at,c.title question_title,c.configuration question_version,
                      d.name dataset_name,d.version dataset_version,
                      coalesce((select jsonb_agg(jsonb_build_object('id',sf.id,'original_filename',sf.original_filename,
                         'media_type',sf.media_type,'size_bytes',sf.size_bytes,'created_at',sf.created_at) order by sf.created_at)
                         from public.submission_files sf where sf.submission_id=s.id),'[]'::jsonb) files,
                      er.automated_score,er.evaluation_details,ej.status evaluation_status
               from public.submissions s join public.challenges c on c.id=s.challenge_id
               join public.rounds r on r.id=c.round_id left join public.datasets d on d.id=c.dataset_id
               left join public.evaluation_results er on er.submission_id=s.id
               left join public.evaluation_jobs ej on ej.submission_id=s.id
               where s.team_id=%s and r.sequence=1 order by s.submitted_at""", (team_id,),
        ).fetchall()
        if round1:
            from app.services.evaluator import compute_round1_evaluation
            r1_ctrl = self.connection.execute(
                """select r.ends_at, sr.allocated_minutes,
                          case when rc.started_at is null then r.ends_at
                               else coalesce(
                                 r.ends_at,
                                 rc.started_at + make_interval(mins=>coalesce(sr.allocated_minutes, 120))
                                   + make_interval(secs=>coalesce(rc.extension_seconds,0)+coalesce(rc.accumulated_pause_seconds,0))
                               ) end effective_deadline
                   from public.rounds r
                   left join public.round_runtime_controls rc on rc.round_id=r.id
                   left join public.competition_schedules s on s.status='published'
                   left join public.competition_schedule_rounds sr on sr.schedule_id=s.id and sr.round_id=r.id
                   where r.sequence=1 limit 1"""
            ).fetchone()
            r1_deadline = (r1_ctrl.get("effective_deadline") or r1_ctrl.get("ends_at")) if r1_ctrl else None
            r1_alloc = float(r1_ctrl.get("allocated_minutes") or 120) * 60.0 if r1_ctrl else 7200.0
            for sub in round1:
                if sub.get("automated_score") is None:
                    sub_time = sub.get("finalized_at") or sub.get("submitted_at")
                    rem_secs = (
                        max(0.0, (r1_deadline - sub_time).total_seconds())
                        if r1_deadline and sub_time
                        else 0.0
                    )
                    score, details = compute_round1_evaluation(
                        sub.get("structured_answer") or {},
                        sub.get("code"),
                        sub.get("files") or [],
                        remaining_seconds=rem_secs,
                        allocated_seconds=r1_alloc,
                    )
                    sub["automated_score"] = score
                    sub["evaluation_details"] = details
                    try:
                        self.connection.execute(
                            """insert into public.evaluation_results(submission_id, automated_score, evaluation_details)
                               values(%s, %s, %s)
                               on conflict(submission_id) do update set automated_score=excluded.automated_score, evaluation_details=excluded.evaluation_details""",
                            (sub["id"], score, Jsonb(details)),
                        )
                    except Exception:
                        pass
        if not round1:
            draft1 = self.connection.execute(
                """select d.id,d.challenge_id,'code' submission_type,d.code,d.structured_answer,d.revision as version,'in_progress' status,
                          d.created_at submitted_at,d.updated_at finalized_at,c.title question_title,c.configuration question_version,
                          coalesce((select jsonb_agg(jsonb_build_object('id',sf.id,'original_filename',sf.original_filename,
                             'media_type',sf.media_type,'size_bytes',sf.size_bytes,'created_at',sf.created_at) order by sf.created_at)
                             from public.submission_draft_files sf where sf.draft_id=d.id),'[]'::jsonb) files,
                          null automated_score,'{}'::jsonb evaluation_details,'in_progress' evaluation_status
                   from public.submission_drafts d join public.challenges c on c.id=d.challenge_id
                   join public.rounds r on r.id=c.round_id where d.team_id=%s and r.sequence=1""", (team_id,),
            ).fetchall()
            if draft1:
                from app.services.evaluator import compute_round1_evaluation
                for d in draft1:
                    live_score, live_details = compute_round1_evaluation(
                        d["structured_answer"], d["code"], d["files"], remaining_seconds=0.0
                    )
                    d["automated_score"] = live_score
                    d["evaluation_details"] = live_details
                round1 = draft1
        contract = self.connection.execute(
            "select * from public.loan_contracts where team_id=%s order by finalized_at desc limit 1", (team_id,),
        ).fetchone()
        if contract:
            contract["lines"] = self.connection.execute(
                """select l.*,b.borrower_key,b.display_name borrower_name from public.loan_contract_lines l
                   join public.financial_borrowers b on b.id=l.borrower_id where l.contract_id=%s order by b.sort_order""",
                (contract["id"],),
            ).fetchall()
        session = self.connection.execute(
            """select gs.*,fs.unrestricted_cash,fs.unallocated_round2_reserve,fs.restricted_cash,
                      fs.outstanding_withdrawals,fs.loan_exposure,fs.principal_recovered,
                      fs.realized_losses,fs.financing_liabilities,fs.financing_costs,fs.security_commitments
               from public.round3_game_sessions gs
               join public.round3_financial_states fs on fs.session_id=gs.id
               where gs.team_id=%s order by gs.created_at desc limit 1""", (team_id,),
        ).fetchone()
        if session:
            session["history"] = self.connection.execute(
                """select ar.id,ar.expected_revision,ar.resulting_revision,ar.action_plan,ar.actor_user_id,ar.committed_at,
                          coalesce((select jsonb_agg(jsonb_build_object('entry_type',le.entry_type,
                            'resource_key',le.resource_key,'amount',le.amount,'direction',le.direction,
                            'metadata',le.metadata,'created_at',le.created_at) order by le.action_index,le.id)
                            from public.round3_financial_ledger_entries le where le.receipt_id=ar.id),'[]'::jsonb) ledger
                   from public.round3_action_receipts ar where ar.session_id=%s order by ar.committed_at,ar.id""", (session["id"],),
            ).fetchall()
            session["chapters"] = self.connection.execute(
                """select id,chapter_key,turn_closed,state_revision,objective_results,closing_state,completed_at
                   from public.round3_chapter_results where session_id=%s order by completed_at,id""", (session["id"],),
            ).fetchall()
        if self.role == "judge":
            assigned_sequences = {row["sequence"] for row in self.connection.execute(
                """select distinct r.sequence from public.judge_assignments a
                   join public.rounds r on r.id=a.round_id where a.judge_user_id=%s and a.team_id=%s""",
                (self.user.id, team_id),
            ).fetchall()}
            if 1 not in assigned_sequences: round1 = []
            if 2 not in assigned_sequences: contract = None
            if 3 not in assigned_sequences: session = None
        return {"team": team, "round_1": round1, "round_2": contract, "round_3": session}

    def judging_context(self, team_id: UUID, round_id: UUID) -> dict:
        self.require("submissions.read")
        review = self.team_submission_review(team_id)
        round_row = self.connection.execute("select id,sequence,title from public.rounds where id=%s", (round_id,)).fetchone()
        if not round_row:
            raise HTTPException(404, "Round not found.")
        rubric = self.connection.execute(
            """select * from public.judging_rubrics where round_id=%s and status='published'
               order by version desc limit 1""", (round_id,),
        ).fetchone()
        assignments = []
        if rubric:
            assignments = self.connection.execute(
                """select a.id,a.judge_user_id,a.created_at,e.scores,e.comments,e.status,e.revision,e.submitted_at,e.updated_at
                   from public.judge_assignments a left join public.judge_evaluations e on e.assignment_id=a.id
                   where a.team_id=%s and a.round_id=%s and a.rubric_id=%s order by a.created_at""",
                (team_id, round_id, rubric["id"]),
            ).fetchall()
        if self.role == "judge":
            assignments = [item for item in assignments if item["judge_user_id"] == self.user.id]
            if rubric and not assignments:
                raise HTTPException(403, "This team and round are not assigned to the current judge.")
        evidence_key = f"round_{round_row['sequence']}"
        return {"team": review["team"], "round": round_row, "rubric": rubric,
                "assignments": assignments, "submission": review[evidence_key]}

    @staticmethod
    def _validate_scores(categories: list[dict], scores: dict[str, str]) -> dict[str, str]:
        normalized: dict[str, str] = {}
        for category in categories:
            key = str(category.get("key") or category.get("id") or "")
            if not key or key not in scores:
                raise HTTPException(422, "Every rubric category requires a score.")
            try:
                value = Decimal(str(scores[key])); maximum = Decimal(str(category.get("max_score")))
            except (InvalidOperation, TypeError):
                raise HTTPException(422, "Rubric scores must be valid numbers.") from None
            if value < 0 or value > maximum:
                raise HTTPException(422, f"Score for {key} must be between 0 and {maximum}.")
            normalized[key] = str(value)
        if set(scores) != set(normalized):
            raise HTTPException(422, "Scores contain an unknown rubric category.")
        return normalized

    def save_evaluation(self, assignment_id: UUID, scores: dict[str, str], comments: str,
                        expected_revision: int | None, submit: bool) -> dict:
        self.require("judging.write")
        with self.connection.transaction():
            assignment = self.connection.execute(
                """select a.*,r.categories from public.judge_assignments a
                   join public.judging_rubrics r on r.id=a.rubric_id where a.id=%s for update""",
                (assignment_id,),
            ).fetchone()
            if not assignment:
                raise HTTPException(404, "Judge assignment not found.")
            if self.role == "judge" and assignment["judge_user_id"] != self.user.id:
                raise HTTPException(403, "This evaluation is assigned to another judge.")
            normalized = self._validate_scores(assignment["categories"], scores)
            current = self.connection.execute(
                "select * from public.judge_evaluations where assignment_id=%s for update", (assignment_id,)
            ).fetchone()
            if current and expected_revision != current["revision"]:
                raise HTTPException(409, "The evaluation changed elsewhere. Reload before saving.")
            if not current and expected_revision is not None:
                raise HTTPException(409, "The evaluation has not been created yet.")
            status = "submitted" if submit else "draft"
            row = self.connection.execute(
                """insert into public.judge_evaluations(assignment_id,scores,comments,status,submitted_at)
                   values(%s,%s,%s,%s,case when %s then now() else null end)
                   on conflict(assignment_id) do update set scores=excluded.scores,comments=excluded.comments,
                     status=excluded.status,submitted_at=case when %s then coalesce(judge_evaluations.submitted_at,now()) else judge_evaluations.submitted_at end,
                     revision=judge_evaluations.revision+1,updated_at=now()
                   returning *""", (assignment_id, Jsonb(normalized), comments, status, submit, submit),
            ).fetchone()
            self.audit("admin.judging.saved", "judge_evaluation", row["id"],
                       {"assignment_id": str(assignment_id), "status": status})
            return row

    def results(self) -> dict:
        self.require("submissions.read")
        board = self.leaderboard()
        rounds_meta = self.connection.execute("select id, sequence, title from public.rounds order by sequence").fetchall()
        flat_rows: list[dict] = []
        for team in board["leaderboard"]:
            for r in rounds_meta:
                seq = int(r["sequence"])
                score_val = team.get(f"round_{seq}_score")
                flat_rows.append({
                    "team_id": team["team_id"],
                    "team_name": team["team_name"],
                    "round_id": r["id"],
                    "sequence": seq,
                    "title": r["title"],
                    "automated_score": score_val,
                    "manual_score": None,
                    "total_score": score_val,
                    "released_at": None,
                    "updated_at": board["server_time"],
                })
        return {
            "rows": flat_rows,
            "leaderboard": board["leaderboard"],
            "latest_publication": board["latest_publication"],
            "server_time": board["server_time"],
        }

    def settings_summary(self) -> dict:
        self.require("rounds.write")
        schedule = self.schedule()
        return {"competition_name": "FinQuest — The Gringotts Chronicles",
                "authentication_model": "one_shared_login_per_team",
                "schedule_status": schedule.get("status"),
                "schedule_total_minutes": schedule.get("total_minutes", 120),
                "rounds": self.round_controls(), "administrator_role": self.role}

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
