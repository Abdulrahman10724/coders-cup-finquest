import secrets
import string
from functools import lru_cache
from uuid import UUID

from fastapi import HTTPException
from supabase import Client, create_client

from app.core.config import Settings

TEAM_EMAIL_DOMAIN = "teams.finquest.invalid"


def generate_temporary_password(length: int = 20) -> str:
    """Generate a policy-friendly password without storing or logging it."""
    alphabet = string.ascii_letters + string.digits + "!@#$%&*-_"
    while True:
        value = "".join(secrets.choice(alphabet) for _ in range(length))
        if (any(c.islower() for c in value) and any(c.isupper() for c in value)
                and any(c.isdigit() for c in value) and any(c in "!@#$%&*-_" for c in value)):
            return value


def team_auth_email(login_id: str) -> str:
    return f"{login_id}@{TEAM_EMAIL_DOMAIN}"


@lru_cache(maxsize=4)
def _service_client(url: str, key: str) -> Client:
    return create_client(url, key)


class CredentialService:
    def __init__(self, settings: Settings):
        if not settings.supabase_url or not settings.supabase_service_role_key:
            raise HTTPException(503, "Supabase administrative authentication is not configured.")
        self.client = _service_client(
            str(settings.supabase_url).rstrip("/"),
            settings.supabase_service_role_key.get_secret_value(),
        )

    def create_team_identity(self, login_id: str, password: str) -> UUID:
        try:
            response = self.client.auth.admin.create_user({
                "email": team_auth_email(login_id), "password": password,
                "email_confirm": True, "user_metadata": {"account_kind": "team"},
            })
            if not response.user:
                raise RuntimeError("No user returned")
            return UUID(str(response.user.id))
        except Exception as exc:
            raise HTTPException(503, "Team login provisioning failed; no credentials were issued.") from exc

    def rotate_password(self, auth_user_id: UUID, password: str) -> None:
        try:
            self.client.auth.admin.update_user_by_id(str(auth_user_id), {"password": password})
        except Exception as exc:
            raise HTTPException(503, "Credential rotation failed; the existing password remains authoritative.") from exc

    def remove_failed_identity(self, auth_user_id: UUID) -> None:
        try:
            self.client.auth.admin.delete_user(str(auth_user_id))
        except Exception:
            pass
