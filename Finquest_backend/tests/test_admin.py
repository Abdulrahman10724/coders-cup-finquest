from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.core.security import AuthenticatedUser
from app.main import create_app
from app.repositories.admin import AdminRepository
from app.schemas.admin import (
    CompetitionTimerCommand, RoundControlCommand, RoundSwitchCommand, ScheduleWrite, TeamCreate,
)
from app.services.credentials import generate_temporary_password, team_auth_email
from app.services.evaluator import compute_round2_evaluation


class NoopConnection:
    pass


def test_generated_password_is_strong_and_not_derived_from_login():
    first = generate_temporary_password()
    second = generate_temporary_password()
    assert first != second
    assert len(first) == 20
    assert any(c.islower() for c in first)
    assert any(c.isupper() for c in first)
    assert any(c.isdigit() for c in first)
    assert any(not c.isalnum() for c in first)
    assert team_auth_email("team-phoenix") == "team-phoenix@teams.finquest.invalid"


def test_team_registration_requires_one_captain_and_safe_login_id():
    valid = TeamCreate(name="Team Phoenix", login_id="team-phoenix", members=[
        {"display_name": "Captain", "designation": "captain"},
        {"display_name": "Member", "designation": "member"},
    ])
    assert len(valid.members) == 2
    with pytest.raises(ValidationError):
        TeamCreate(name="Team", login_id="Bad Login", members=[{"display_name": "A", "designation": "captain"}])
    with pytest.raises(ValidationError, match="Exactly one"):
        TeamCreate(name="Team", login_id="team-safe", members=[{"display_name": "A", "designation": "member"}])


def test_schedule_requires_exactly_120_minutes_and_three_rounds():
    ids = [uuid4() for _ in range(3)]
    schedule = ScheduleWrite(rounds=[{"round_id": value, "allocated_minutes": 40} for value in ids])
    assert sum(item.allocated_minutes for item in schedule.rounds) == 120
    with pytest.raises(ValidationError, match="120"):
        ScheduleWrite(rounds=[{"round_id": value, "allocated_minutes": 30} for value in ids])


def test_extension_command_requires_minutes_and_reason():
    assert RoundControlCommand(action="extend", expected_revision=1, reason="Network outage", extension_minutes=5)
    assert RoundControlCommand(action="unlock", expected_revision=2, reason="Authorized reopening")
    with pytest.raises(ValidationError):
        RoundControlCommand(action="extend", expected_revision=1, reason="Network outage")


def test_admin_permission_matrix_denies_judge_round_control():
    repo = AdminRepository(NoopConnection(), AuthenticatedUser(id=uuid4(), email="judge@example.test"), "judge")
    with pytest.raises(HTTPException) as caught:
        repo.require("rounds.write")
    assert caught.value.status_code == 403
    repo.require("submissions.read")


def test_admin_routes_require_a_verified_session():
    client = TestClient(create_app(Settings(_env_file=None, app_env="test")))
    response = client.get("/api/v1/admin/me")
    assert response.status_code == 401
    assert "participant session" in response.json()["error"]["message"]
    assert client.post(
        "/api/v1/admin/round2-score-reconciliation", json={"apply": False}
    ).status_code == 401


class Result:
    def fetchall(self): return []


class RecordingConnection:
    def __init__(self): self.sql = []
    def execute(self, query, _params=None): self.sql.append(query); return Result()


def test_team_projection_uses_current_round3_schema():
    connection = RecordingConnection()
    repo = AdminRepository(connection, AuthenticatedUser(id=uuid4(), email="admin@example.test"), "super_admin")
    assert repo.teams() == []
    query = connection.sql[-1]
    assert "turn_status='finalized'" in query
    assert "gs.status" not in query


def test_rubric_scores_are_server_validated():
    categories = [{"key": "analysis", "max_score": "10"}, {"key": "evidence", "max_score": "5"}]
    assert AdminRepository._validate_scores(categories, {"analysis": "8.5", "evidence": "5"}) == {
        "analysis": "8.5", "evidence": "5",
    }
    with pytest.raises(HTTPException) as caught:
        AdminRepository._validate_scores(categories, {"analysis": "11", "evidence": "5"})
    assert caught.value.status_code == 422


def test_unified_competition_timer_and_round_switch_commands():
    start_cmd = CompetitionTimerCommand(action="start")
    assert start_cmd.action == "start"
    extend_cmd = CompetitionTimerCommand(action="extend", extension_minutes=15, reason="Venue Wi-Fi delay")
    assert extend_cmd.extension_minutes == 15
    lock_cmd = CompetitionTimerCommand(action="lock", reason="Temporary lock")
    unlock_cmd = CompetitionTimerCommand(action="unlock", reason="Reopen global timer")
    assert lock_cmd.action == "lock" and unlock_cmd.action == "unlock"
    with pytest.raises(ValidationError):
        CompetitionTimerCommand(action="extend", reason="Missing minutes")
    switch_cmd = RoundSwitchCommand(round_sequence=2)
    assert switch_cmd.round_sequence == 2


def test_round2_evaluation_produces_clean_numeric_points_without_currency_suffix():
    pts, details = compute_round2_evaluation(
        portfolio_evaluation={
            "total_allocated": "320",
            "remaining_treasury": "80",
            "total_expected_net_profit": "48",
            "total_ecl": "8",
        },
        compliance_evaluation={
            "portfolio_compliance_valid": True,
            "prohibited_financing_violations": 0,
            "borrowers": [{"assessment_correct": True} for _ in range(6)],
        },
        benchmark_evaluation={"points_unrounded": "40"},
        treasury_amount="400",
    )
    assert isinstance(pts, float)
    assert pts == 100.0
    assert details["scoring_version"] == "round2-40-40-20-benchmark-v1"
    assert details["benchmark_accuracy_points"] == 40.0
    assert details["financial_return_points"] == 40.0
    assert details["compliance_points"] == 20.0
    assert details["discipline_points"] == 0.0


def test_create_team_defaults_password_to_login_id_2026_and_supports_60_plus_teams(monkeypatch):
    from app.api.v1.admin import create_team, teams as teams_endpoint
    from app.schemas.admin import TeamMemberInput
    from app.services.credentials import CredentialService

    created_identities = []

    def fake_create_identity(self, login_id: str, password: str):
        created_identities.append((login_id, password))
        return uuid4()

    monkeypatch.setattr(CredentialService, "create_team_identity", fake_create_identity)

    class StubRepo:
        def __init__(self, role="super_admin"):
            self.listed = None
            self.role = role

        def require(self, _cap):
            return None

        def create_team(self, *, name, login_id, auth_user_id, members, issued_password_enc=None):
            return {"id": uuid4(), "name": name, "login_id": login_id, "issued_password_enc": issued_password_enc}

        def teams(self, search, status, limit, offset):
            self.listed = (search, status, limit, offset)
            return []

    repo = StubRepo()
    settings = Settings()
    payload = TeamCreate(
        name="AI",
        login_id="ai",
        members=[TeamMemberInput(display_name="Captain One", designation="captain", contact_email="captain@example.test")],
    )
    issued = create_team(payload, repo=repo, settings=settings)
    assert created_identities == [("ai", "ai@2026")]
    assert issued["temporary_password"] == "ai@2026"

    teams_endpoint(search=None, status=None, limit=500, offset=0, repo=repo, settings=settings)
    assert repo.listed == (None, None, 500, 0)


def test_credential_service_finds_existing_user_across_pages():
    from types import SimpleNamespace
    from app.services.credentials import CredentialService

    target_id = uuid4()
    updated = []
    page_calls = []

    class StubAdmin:
        def create_user(self, _payload):
            raise RuntimeError("User already registered (422)")

        def list_users(self, page=1, per_page=100):
            page_calls.append((page, per_page))
            if page == 1:
                return [SimpleNamespace(id=uuid4(), email=f"other{i}@teams.finquest.invalid") for i in range(100)]
            if page == 2:
                return [SimpleNamespace(id=target_id, email="ai@teams.finquest.invalid")]
            return []

        def update_user_by_id(self, user_id, attrs):
            updated.append((user_id, attrs))

    svc = object.__new__(CredentialService)
    svc.client = SimpleNamespace(auth=SimpleNamespace(admin=StubAdmin()))

    resolved = svc.create_team_identity("ai", "ai@2026")
    assert resolved == target_id
    assert page_calls == [(1, 100), (2, 100)]
    assert updated == [(str(target_id), {"password": "ai@2026", "user_metadata": {"account_kind": "team"}})]


def test_team_detail_decrypts_password_for_organizer_only():
    from app.api.v1.admin import team_detail as team_detail_endpoint
    from app.services.credentials import decrypt_team_password, encrypt_team_password

    settings = Settings(supabase_service_role_key="test-service-role-key-secret")
    token = encrypt_team_password("ai@2026", settings)
    assert token is not None
    assert "ai@2026" not in token
    assert decrypt_team_password(token, settings) == "ai@2026"
    assert decrypt_team_password("corrupted-token", settings) is None

    class StubDetailRepo:
        def __init__(self, role: str):
            self.role = role

        def team_detail(self, team_id):
            return {
                "id": team_id,
                "name": "AI",
                "login_id": "ai",
                "issued_password_enc": token,
                "members": [],
            }

    tid = uuid4()
    organizer_view = team_detail_endpoint(tid, repo=StubDetailRepo("organizer"), settings=settings)
    assert "issued_password_enc" not in organizer_view
    assert organizer_view["team_password"] == "ai@2026"

    support_view = team_detail_endpoint(tid, repo=StubDetailRepo("support"), settings=settings)
    assert "issued_password_enc" not in support_view
    assert support_view["team_password"] is None


def test_teams_list_decrypts_password_for_organizer_and_hides_for_support():
    from app.api.v1.admin import teams as teams_endpoint
    from app.services.credentials import encrypt_team_password

    settings = Settings(supabase_service_role_key="test-service-role-key-secret")
    token = encrypt_team_password("ai@2026", settings)

    class StubListRepo:
        def __init__(self, role: str):
            self.role = role

        def teams(self, search, status, limit, offset):
            return [{
                "id": uuid4(),
                "name": "AI",
                "status": "active",
                "login_id": "ai",
                "login_status": "active",
                "issued_password_enc": token,
                "captain": "Captain One",
                "member_count": 2,
                "round_1_status": "not_started",
                "round_2_status": "not_started",
                "round_3_status": "not_started",
            }]

    org_rows = teams_endpoint(search=None, status=None, limit=200, offset=0, repo=StubListRepo("organizer"), settings=settings)
    assert len(org_rows) == 1
    assert "issued_password_enc" not in org_rows[0]
    assert org_rows[0]["team_password"] == "ai@2026"

    sup_rows = teams_endpoint(search=None, status=None, limit=200, offset=0, repo=StubListRepo("support"), settings=settings)
    assert "issued_password_enc" not in sup_rows[0]
    assert sup_rows[0]["team_password"] is None


def test_reset_credentials_supports_custom_password_and_random_fallback(monkeypatch):
    from app.api.v1.admin import reset_credentials
    from app.schemas.admin import CredentialResetRequest
    from app.services.credentials import CredentialService, decrypt_team_password

    rotated_calls = []

    def fake_rotate(self, auth_user_id, password):
        rotated_calls.append((auth_user_id, password))

    monkeypatch.setattr(CredentialService, "rotate_password", fake_rotate)

    class StubResetRepo:
        def __init__(self):
            self.stored = []

        def require(self, _cap):
            return None

        def credential_account(self, _team_id, lock=False):
            return {"team_name": "Rafay", "login_id": "rafay", "auth_user_id": uuid4()}

        def credential_rotated(self, team_id, issued_password_enc=None):
            self.stored.append((team_id, issued_password_enc))
            return {}

    repo = StubResetRepo()
    settings = Settings(supabase_service_role_key="test-service-role-key-secret")
    tid = uuid4()

    custom = reset_credentials(tid, payload=CredentialResetRequest(password="  CustomPass@99  "), repo=repo, settings=settings)
    assert custom["temporary_password"] == "CustomPass@99"
    assert rotated_calls[-1][1] == "CustomPass@99"
    assert decrypt_team_password(repo.stored[-1][1], settings) == "CustomPass@99"

    fallback = reset_credentials(tid, payload=None, repo=repo, settings=settings)
    assert len(fallback["temporary_password"]) == 20
    assert decrypt_team_password(repo.stored[-1][1], settings) == fallback["temporary_password"]

    with pytest.raises(ValidationError):
        CredentialResetRequest(password="short")
