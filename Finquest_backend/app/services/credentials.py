import base64
import hashlib
import secrets
import string
from functools import lru_cache
from uuid import UUID

from cryptography.fernet import Fernet, InvalidToken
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


def _team_password_fernet(settings: Settings) -> Fernet | None:
    secret = settings.supabase_service_role_key.get_secret_value()
    if not secret:
        return None
    digest = hashlib.sha256(f"finquest-team-cred:{secret}".encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_team_password(password: str, settings: Settings) -> str | None:
    cipher = _team_password_fernet(settings)
    if cipher is None or not password:
        return None
    return cipher.encrypt(password.encode("utf-8")).decode("ascii")


def decrypt_team_password(token: str | None, settings: Settings) -> str | None:
    if not token:
        return None
    cipher = _team_password_fernet(settings)
    if cipher is None:
        return None
    try:
        return cipher.decrypt(token.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError):
        return None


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

    def _find_user_by_email(self, email: str):
        page = 1
        while page <= 100:
            batch = self.client.auth.admin.list_users(page=page, per_page=100)
            if not batch:
                return None
            found = next((u for u in batch if u.email == email), None)
            if found is not None:
                return found
            page += 1
        return None

    def create_team_identity(self, login_id: str, password: str) -> UUID:
        if len(password) < 6:
            raise HTTPException(400, "Password must be at least 6 characters long.")
        email = team_auth_email(login_id)
        try:
            response = self.client.auth.admin.create_user({
                "email": email, "password": password,
                "email_confirm": True, "user_metadata": {"account_kind": "team"},
            })
            if not response.user:
                raise RuntimeError("No user returned")
            return UUID(str(response.user.id))
        except Exception as exc:
            err_msg = str(exc).lower()
            if "already" in err_msg or "registered" in err_msg or "exists" in err_msg or "422" in err_msg:
                try:
                    found = self._find_user_by_email(email)
                    if found:
                        self.client.auth.admin.update_user_by_id(
                            str(found.id),
                            {"password": password, "user_metadata": {"account_kind": "team"}}
                        )
                        return UUID(str(found.id))
                except Exception:
                    pass

            if "password" in err_msg and ("character" in err_msg or "short" in err_msg or "length" in err_msg):
                raise HTTPException(400, "Password must be at least 6 characters long.") from exc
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
