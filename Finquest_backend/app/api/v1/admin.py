from pathlib import Path
from urllib.parse import urlparse
from uuid import UUID

import psycopg
from fastapi import APIRouter, Body, Depends, Query

from app.core.config import Settings, get_settings
from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.repositories.admin import AdminRepository, ROLE_PERMISSIONS
from app.schemas.admin import (
    AdminIdentity, AnnouncementCreate, CompetitionTimerCommand, CredentialIssue, CredentialResetRequest,
    EvaluationWrite, RoundControlCommand, RoundSwitchCommand,
    ScheduleWrite, ScoreReconciliationRequest, TeamAdminSummary, TeamCreate, TeamStatusWrite,
)
from app.services.credentials import (
    CredentialService,
    decrypt_team_password,
    encrypt_team_password,
    generate_temporary_password,
)
from app.content.loader import load_content, publication_plan
from scripts.content import publish as publish_content

router = APIRouter(prefix="/admin", tags=["admin"])


def admin_repository(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
) -> AdminRepository:
    row = connection.execute(
        "select role from private.organizer_roles where user_id=%s", (user.id,),
    ).fetchone()
    if not row:
        from fastapi import HTTPException
        raise HTTPException(403, "An authorized administrative account is required.")
    return AdminRepository(connection, user, row["role"])


@router.get("/me", response_model=AdminIdentity)
def admin_me(repo: AdminRepository = Depends(admin_repository)):
    return {"user_id": repo.user.id, "email": repo.user.email, "role": repo.role}


@router.get("/dashboard")
def dashboard(repo: AdminRepository = Depends(admin_repository)):
    return repo.dashboard()


@router.get("/teams", response_model=list[TeamAdminSummary])
def teams(
    search: str | None = Query(default=None, max_length=100),
    status: str | None = Query(default=None, pattern="^(active|suspended|archived)$"),
    limit: int = Query(default=200, ge=1, le=500), offset: int = Query(default=0, ge=0),
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    rows = repo.teams(search, status, limit, offset)
    can_view_passwords = "credentials.write" in ROLE_PERMISSIONS.get(repo.role, set())
    for row in rows:
        enc = row.pop("issued_password_enc", None)
        row["team_password"] = decrypt_team_password(enc, settings) if can_view_passwords else None
    return rows


@router.get("/teams/{team_id}")
def team_detail(
    team_id: UUID,
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    detail = repo.team_detail(team_id)
    enc = detail.pop("issued_password_enc", None)
    if "credentials.write" in ROLE_PERMISSIONS.get(repo.role, set()):
        detail["team_password"] = decrypt_team_password(enc, settings)
    else:
        detail["team_password"] = None
    return detail


@router.post("/teams/{team_id}/status")
def team_status(team_id: UUID, payload: TeamStatusWrite,
                repo: AdminRepository = Depends(admin_repository)):
    return repo.set_team_status(team_id, payload.status, payload.reason)


@router.post("/teams", response_model=CredentialIssue, status_code=201)
def create_team(
    payload: TeamCreate, repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    repo.require("teams.write")
    password = (
        payload.password.strip()
        if payload.password and payload.password.strip()
        else f"{payload.login_id}@2026"
    )
    credentials = CredentialService(settings)
    auth_user_id = credentials.create_team_identity(payload.login_id, password)
    try:
        team = repo.create_team(
            name=payload.name, login_id=payload.login_id, auth_user_id=auth_user_id,
            members=[item.model_dump() for item in payload.members],
            issued_password_enc=encrypt_team_password(password, settings),
        )
    except Exception:
        credentials.remove_failed_identity(auth_user_id)
        raise
    return {"team_id": team["id"], "team_name": team["name"], "login_id": payload.login_id,
            "temporary_password": password, "login_url": str(settings.participant_login_url)}


@router.post("/teams/{team_id}/credentials/reset", response_model=CredentialIssue)
def reset_credentials(
    team_id: UUID,
    payload: CredentialResetRequest | None = Body(default=None),
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    repo.require("credentials.write")
    account = repo.credential_account(team_id, lock=True)
    password = (
        payload.password.strip()
        if payload and payload.password and payload.password.strip()
        else generate_temporary_password()
    )
    CredentialService(settings).rotate_password(account["auth_user_id"], password)
    repo.credential_rotated(team_id, issued_password_enc=encrypt_team_password(password, settings))
    return {"team_id": team_id, "team_name": account["team_name"], "login_id": account["login_id"],
            "temporary_password": password, "login_url": str(settings.participant_login_url)}


@router.delete("/teams/{team_id}")
@router.post("/teams/{team_id}/delete")
def delete_team(
    team_id: UUID,
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    repo.require("teams.write")
    login_acc = repo.connection.execute(
        "select auth_user_id from private.team_login_accounts where team_id=%s", (team_id,)
    ).fetchone()

    result = repo.delete_team(team_id)

    if login_acc and login_acc.get("auth_user_id"):
        try:
            creds = CredentialService(settings)
            creds.remove_failed_identity(login_acc["auth_user_id"])
        except Exception:
            pass

    return result


@router.post("/teams/{team_id}/flush")
def flush_team_submissions(
    team_id: UUID,
    repo: AdminRepository = Depends(admin_repository),
):
    repo.require("teams.write")
    return repo.flush_team_submissions(team_id)


@router.post("/teams/flush-all")
def flush_all_teams(
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    repo.require("teams.write")
    try:
        accs = repo.connection.execute(
            "select auth_user_id from private.team_login_accounts"
        ).fetchall()
        creds = CredentialService(settings)
        for a in accs:
            if a.get("auth_user_id"):
                creds.remove_failed_identity(a["auth_user_id"])
    except Exception:
        pass

    return repo.flush_all_teams()


@router.get("/schedule")
def schedule(repo: AdminRepository = Depends(admin_repository)):
    return repo.schedule()


@router.put("/schedule")
def save_schedule(payload: ScheduleWrite, repo: AdminRepository = Depends(admin_repository)):
    return repo.save_schedule([item.model_dump() for item in payload.rounds], payload.expected_revision)


@router.post("/schedule/{schedule_id}/publish")
def publish_schedule(schedule_id: UUID, expected_revision: int,
                     repo: AdminRepository = Depends(admin_repository)):
    return repo.publish_schedule(schedule_id, expected_revision)


@router.get("/round-control")
def round_controls(repo: AdminRepository = Depends(admin_repository)):
    return repo.round_controls()


@router.get("/competition-timer")
def get_competition_timer(
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    timer = repo.competition_timer(duration_minutes=settings.competition_total_minutes)
    # The admin panel polls this too, so time-up auto-submit runs even if no team is online.
    from app.services.competition_clock import read_clock
    from app.services.time_up import trigger_if_time_up

    trigger_if_time_up(read_clock(repo.connection), settings)
    return timer


@router.post("/competition-timer")
def control_competition_timer(
    payload: CompetitionTimerCommand,
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    return repo.control_competition_timer(
        action=payload.action,
        reason=payload.reason,
        expected_revision=payload.expected_revision,
        extension_minutes=payload.extension_minutes,
        # Always the single competition duration, so every round and the admin agree.
        duration_minutes=settings.competition_total_minutes,
    )


@router.post("/round-switch")
def switch_active_round(
    payload: RoundSwitchCommand,
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    return repo.switch_active_round(
        round_sequence=payload.round_sequence,
        reason=payload.reason,
        duration_minutes=settings.competition_total_minutes,
    )


@router.get("/leaderboard")
def leaderboard(repo: AdminRepository = Depends(admin_repository)):
    return repo.leaderboard()


@router.post("/round2-score-reconciliation")
def reconcile_round2_scores(
    payload: ScoreReconciliationRequest,
    repo: AdminRepository = Depends(admin_repository),
):
    return repo.reconcile_round2_scores(apply=payload.apply)


@router.get("/content")
def content_status(
    repo: AdminRepository = Depends(admin_repository),
    connection: psycopg.Connection = Depends(get_database),
):
    content_root = Path(__file__).resolve().parents[4] / "competition-content"
    plan = publication_plan(load_content(content_root))
    published = connection.execute(
        """select content_key,version,state,published_at from public.competition_content_versions
           where state='published' order by content_key"""
    ).fetchall()
    return {"source": plan, "database": published}


@router.post("/content/publish-approved")
def publish_approved_content(
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    repo.require("content.write")
    content_root = Path(__file__).resolve().parents[4] / "competition-content"
    items = load_content(content_root)
    project_ref = urlparse(str(settings.supabase_url)).hostname.split(".")[0] if settings.supabase_url else ""
    published = publish_content(settings, items, project_ref)
    repo.audit("admin.content.published", "competition_content", None,
               {"versions": [{"key": item["key"], "version": item["version"]} for item in published]})
    return {"published": published, "source": publication_plan(items)}


@router.post("/round-control/{round_id}")
def control_round(round_id: UUID, payload: RoundControlCommand,
                  repo: AdminRepository = Depends(admin_repository)):
    return repo.control_round(round_id, payload.action, payload.expected_revision,
                              payload.reason, payload.extension_minutes)


@router.get("/teams/{team_id}/submissions")
def team_submissions(team_id: UUID, repo: AdminRepository = Depends(admin_repository)):
    return repo.team_submission_review(team_id)


@router.get("/submissions/files/{file_id}/download-url")
def submission_file_download_url(
    file_id: UUID,
    repo: AdminRepository = Depends(admin_repository),
    settings: Settings = Depends(get_settings),
):
    repo.require("submissions.read")
    file_row = repo.connection.execute(
        "select storage_path, original_filename from public.submission_files where id=%s", (file_id,)
    ).fetchone()
    if not file_row:
        from fastapi import HTTPException
        raise HTTPException(404, "Submission file not found.")
    from app.services.storage import signed_submission_file
    url = signed_submission_file(settings, file_row["storage_path"])
    return {"url": url, "filename": file_row["original_filename"]}


@router.get("/judging")
def judging(team_id: UUID, round_id: UUID, repo: AdminRepository = Depends(admin_repository)):
    return repo.judging_context(team_id, round_id)


@router.put("/judging/{assignment_id}")
def save_judging(assignment_id: UUID, payload: EvaluationWrite,
                 repo: AdminRepository = Depends(admin_repository)):
    return repo.save_evaluation(assignment_id, payload.scores, payload.comments,
                                payload.expected_revision, payload.submit)


@router.get("/results")
def results(repo: AdminRepository = Depends(admin_repository)):
    return repo.results()


@router.get("/settings")
def settings(repo: AdminRepository = Depends(admin_repository)):
    return repo.settings_summary()


@router.post("/announcements", status_code=201)
def announcement(payload: AnnouncementCreate, repo: AdminRepository = Depends(admin_repository)):
    return repo.announce(payload.title, payload.content, payload.round_id)


@router.get("/audit-logs")
def audit_logs(limit: int = Query(default=50, ge=1, le=100), offset: int = Query(default=0, ge=0),
               repo: AdminRepository = Depends(admin_repository)):
    return repo.audit_events(limit, offset)
