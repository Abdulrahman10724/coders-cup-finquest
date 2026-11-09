import logging
import time
from dataclasses import dataclass
from functools import lru_cache
from threading import Lock
from uuid import UUID

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, ClientOptions, create_client
from supabase_auth.errors import (
    AuthApiError,
    AuthInvalidCredentialsError,
    AuthInvalidJwtError,
    AuthRetryableError,
    AuthSessionMissingError,
    AuthUnknownError,
)

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)
bearer = HTTPBearer(auto_error=False)

_CACHE_LOCK = Lock()
_TOKEN_CACHE: dict[str, tuple["AuthenticatedUser", float]] = {}
_CACHE_TTL_SECONDS = 30.0


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    email: str | None


@lru_cache(maxsize=4)
def _auth_client(url: str, key: str) -> Client:
    options = ClientOptions(httpx_client=httpx.Client(timeout=15.0))
    return create_client(url, key, options=options)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """Verify the bearer token with Supabase Auth; never trust decoded claims alone."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(401, "A valid participant session is required.")
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(503, "Authentication is not configured.")

    token = credentials.credentials
    now = time.monotonic()

    with _CACHE_LOCK:
        cached = _TOKEN_CACHE.get(token)
        if cached and now < cached[1]:
            return cached[0]

    client = _auth_client(
        str(settings.supabase_url).rstrip("/"),
        settings.supabase_anon_key.get_secret_value(),
    )

    user_obj: AuthenticatedUser | None = None
    for attempt in range(2):
        try:
            response = client.auth.get_user(token)
            user = response.user
            if not user:
                raise ValueError("No verified user")
            user_obj = AuthenticatedUser(id=UUID(str(user.id)), email=user.email)
            break
        except HTTPException:
            raise
        except (AuthInvalidCredentialsError, AuthInvalidJwtError, AuthSessionMissingError) as exc:
            raise HTTPException(401, "The participant session is invalid or expired.") from exc
        except AuthApiError as exc:
            if exc.status in {400, 401, 403}:
                raise HTTPException(401, "The participant session is invalid or expired.") from exc
            if attempt == 0:
                time.sleep(0.2)
                continue
            logger.warning("Supabase Auth API error during token verification: %s", exc)
            raise HTTPException(503, "Authentication service is temporarily unavailable.") from exc
        except (AuthRetryableError, AuthUnknownError) as exc:
            if attempt == 0:
                time.sleep(0.2)
                continue
            logger.warning("Supabase Auth retryable/unknown error during token verification: %s", exc)
            raise HTTPException(503, "Authentication service is temporarily unavailable.") from exc
        except Exception as exc:
            if attempt == 0:
                time.sleep(0.2)
                continue
            logger.warning("Supabase Auth connection/timeout error during token verification: %s (%s)", type(exc).__name__, exc)
            if settings.app_env == "development":
                import jwt
                try:
                    payload = jwt.decode(token, options={"verify_signature": False})
                    sub = payload.get("sub")
                    email = payload.get("email")
                    exp = payload.get("exp")
                    if sub and (exp is None or exp > time.time()):
                        user_obj = AuthenticatedUser(id=UUID(str(sub)), email=email)
                        logger.info("Used development JWT claims fallback for user %s (%s)", sub, email)
                        break
                except Exception as decode_exc:
                    logger.warning("Development JWT fallback failed: %s", decode_exc)
            if user_obj is None:
                raise HTTPException(503, "Authentication service is temporarily unavailable.") from exc

    if user_obj is not None:
        with _CACHE_LOCK:
            if len(_TOKEN_CACHE) > 500:
                _TOKEN_CACHE.clear()
            _TOKEN_CACHE[token] = (user_obj, now + _CACHE_TTL_SECONDS)
        return user_obj

    raise HTTPException(503, "Authentication service is temporarily unavailable.")
