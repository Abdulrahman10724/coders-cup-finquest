from dataclasses import dataclass
from functools import lru_cache
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, create_client

from app.core.config import Settings, get_settings

bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    email: str | None


@lru_cache(maxsize=4)
def _auth_client(url: str, key: str) -> Client:
    return create_client(url, key)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """Verify the bearer token with Supabase Auth; never trust decoded claims alone."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(401, "A valid participant session is required.")
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(503, "Authentication is not configured.")
    try:
        client = _auth_client(
            str(settings.supabase_url).rstrip("/"),
            settings.supabase_anon_key.get_secret_value(),
        )
        response = client.auth.get_user(credentials.credentials)
        user = response.user
        if not user:
            raise ValueError("No verified user")
        return AuthenticatedUser(id=UUID(str(user.id)), email=user.email)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(401, "The participant session is invalid or expired.") from exc
