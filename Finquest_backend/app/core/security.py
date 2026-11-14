import base64
from collections import OrderedDict
from dataclasses import dataclass
from functools import lru_cache
import hashlib
import json
import threading
import time
from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, create_client
from supabase_auth.errors import (
    AuthApiError,
    AuthInvalidCredentialsError,
    AuthInvalidJwtError,
    AuthRetryableError,
    AuthSessionMissingError,
    AuthUnknownError,
)

from app.core.config import Settings, get_settings

bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    email: str | None


_TOKEN_CACHE_MAX = 512
_token_cache: OrderedDict[str, tuple[AuthenticatedUser, float]] = OrderedDict()
_token_cache_lock = threading.Lock()


def _jwt_expiry_epoch(token: str) -> float | None:
    parts = token.split(".")
    if len(parts) != 3:
        return None
    try:
        padded = parts[1] + "=" * (-len(parts[1]) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")))
        exp = payload.get("exp")
        return float(exp) if isinstance(exp, (int, float)) else None
    except Exception:
        return None


def _cache_key(url: str, token: str) -> str:
    return hashlib.sha256(f"{url}:{token}".encode("utf-8")).hexdigest()


def clear_verified_token_cache() -> None:
    with _token_cache_lock:
        _token_cache.clear()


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
    raw_token = credentials.credentials
    normalized_url = str(settings.supabase_url).rstrip("/")
    use_cache = settings.app_env != "test" and settings.auth_token_cache_ttl_seconds > 0
    cache_digest = _cache_key(normalized_url, raw_token) if use_cache else ""

    if use_cache:
        now = time.time()
        with _token_cache_lock:
            cached = _token_cache.get(cache_digest)
            if cached is not None:
                cached_user, expires_at = cached
                if now < expires_at:
                    _token_cache.move_to_end(cache_digest)
                    return cached_user
                _token_cache.pop(cache_digest, None)

    try:
        client = _auth_client(
            normalized_url,
            settings.supabase_anon_key.get_secret_value(),
        )
        response = client.auth.get_user(raw_token)
        user = response.user
        if not user:
            raise ValueError("No verified user")
        authenticated = AuthenticatedUser(id=UUID(str(user.id)), email=user.email)
        if use_cache:
            now = time.time()
            ttl_deadline = now + settings.auth_token_cache_ttl_seconds
            jwt_exp = _jwt_expiry_epoch(raw_token)
            effective_exp = min(ttl_deadline, jwt_exp - 2.0) if jwt_exp is not None else ttl_deadline
            if effective_exp > now:
                with _token_cache_lock:
                    _token_cache[cache_digest] = (authenticated, effective_exp)
                    _token_cache.move_to_end(cache_digest)
                    while len(_token_cache) > _TOKEN_CACHE_MAX:
                        _token_cache.popitem(last=False)
        return authenticated
    except HTTPException:
        raise
    except (AuthInvalidCredentialsError, AuthInvalidJwtError, AuthSessionMissingError) as exc:
        raise HTTPException(401, "The participant session is invalid or expired.") from exc
    except AuthApiError as exc:
        if exc.status in {400, 401, 403}:
            raise HTTPException(401, "The participant session is invalid or expired.") from exc
        raise HTTPException(503, "Authentication service is temporarily unavailable.") from exc
    except (AuthRetryableError, AuthUnknownError) as exc:
        raise HTTPException(503, "Authentication service is temporarily unavailable.") from exc
    except Exception as exc:
        raise HTTPException(503, "Authentication service is temporarily unavailable.") from exc
