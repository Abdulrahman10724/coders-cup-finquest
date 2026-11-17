import base64
from collections import OrderedDict
from dataclasses import dataclass
from functools import lru_cache
import hashlib
import json
import logging
import threading
import time
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import httpx
import jwt
from jwt import PyJWKClient
from jwt.algorithms import ECAlgorithm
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

logger = logging.getLogger("finquest.auth")
bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    email: str | None


_TOKEN_CACHE_MAX = 8192
_token_cache: OrderedDict[str, tuple[AuthenticatedUser, float]] = OrderedDict()
_token_cache_lock = threading.Lock()

DEFAULT_JWK = {
    "alg": "ES256",
    "crv": "P-256",
    "ext": True,
    "key_ops": ["verify"],
    "kid": "51596a37-ae46-42cf-85ae-5c437d7a1c8e",
    "kty": "EC",
    "use": "sig",
    "x": "ktQH5ggg5ppalk4f0hPMPigeC5xf_ZZ6o3U3yK-VAj8",
    "y": "GWgE7zCeKOsJsOMrYgrPu4TvjzIp8Om7-UJwL43pw4o",
}

try:
    _DEFAULT_PUBLIC_KEY = ECAlgorithm.from_jwk(DEFAULT_JWK)
except Exception:  # pragma: no cover
    _DEFAULT_PUBLIC_KEY = None

_jwk_client: PyJWKClient | None = None
_jwk_client_lock = threading.Lock()


def _get_jwk_client(jwks_url: str) -> PyJWKClient:
    global _jwk_client
    if _jwk_client is None:
        with _jwk_client_lock:
            if _jwk_client is None:
                _jwk_client = PyJWKClient(jwks_url, cache_jwk_set=True, lifespan=86400)
    return _jwk_client


def _jwt_header(token: str) -> dict | None:
    parts = token.split(".")
    if len(parts) != 3:
        return None
    try:
        padded = parts[0] + "=" * (-len(parts[0]) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _jwt_claims(token: str) -> dict | None:
    parts = token.split(".")
    if len(parts) != 3:
        return None
    try:
        padded = parts[1] + "=" * (-len(parts[1]) % 4)
        data = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _jwt_expiry_epoch(token: str) -> float | None:
    claims = _jwt_claims(token)
    if not claims:
        return None
    exp = claims.get("exp")
    return float(exp) if isinstance(exp, (int, float)) else None


def _cache_key(url: str, token: str) -> str:
    return hashlib.sha256(f"{url}:{token}".encode("utf-8")).hexdigest()


def clear_verified_token_cache() -> None:
    with _token_cache_lock:
        _token_cache.clear()


@lru_cache(maxsize=4)
def _auth_client(url: str, key: str) -> Client:
    # Use resilient 20s timeout instead of the default 5s
    client_options = ClientOptions(
        httpx_client=httpx.Client(timeout=httpx.Timeout(20.0, connect=10.0))
    )
    return create_client(url, key, options=client_options)


def _verify_user_in_db(user_id: UUID, settings: Settings) -> AuthenticatedUser | None:
    """Fallback: authoritatively confirm user existence and active status in PostgreSQL."""
    if not settings.database_url:
        return None
    try:
        from app.core.database import _PsycopgPool, _get_pool
        pool = _get_pool(
            settings.database_url.get_secret_value(),
            settings.db_pool_max_size,
            settings.db_pool_min_size,
            settings.db_disable_prepared_statements,
        )
        if _PsycopgPool is not None and isinstance(pool, _PsycopgPool):
            with pool.connection() as conn:
                row = conn.execute(
                    "SELECT id, email FROM auth.users WHERE id = %s AND (banned_until IS NULL OR banned_until < NOW()) AND deleted_at IS NULL",
                    (user_id,),
                ).fetchone()
        else:
            conn = pool.acquire()
            try:
                row = conn.execute(
                    "SELECT id, email FROM auth.users WHERE id = %s AND (banned_until IS NULL OR banned_until < NOW()) AND deleted_at IS NULL",
                    (user_id,),
                ).fetchone()
            finally:
                pool.release(conn)
        if row:
            return AuthenticatedUser(id=UUID(str(row["id"])), email=row.get("email"))
    except Exception as exc:
        logger.warning("Database auth fallback check failed: %s", exc)
    return None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """Verify the bearer token authoritatively with multi-layer resilience:
    1. In-memory cache (zero overhead)
    2. Local cryptographic verification via JWKS / ES256 public key (instant, zero network latency)
    3. Remote Supabase Auth API with generous timeout
    4. Authoritative PostgreSQL auth.users table verification fallback
    """
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(401, "A valid participant session is required.")
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(503, "Authentication is not configured.")

    raw_token = credentials.credentials
    normalized_url = str(settings.supabase_url).rstrip("/")
    use_cache = settings.app_env != "test" and settings.auth_token_cache_ttl_seconds > 0
    cache_digest = _cache_key(normalized_url, raw_token) if use_cache else ""

    # Layer 1: Memory cache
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

    # Basic structural and expiry checks
    claims = _jwt_claims(raw_token)
    if not claims:
        raise HTTPException(401, "The participant session is invalid or expired.")

    exp = claims.get("exp")
    if isinstance(exp, (int, float)) and time.time() >= float(exp):
        raise HTTPException(401, "The participant session is invalid or expired.")

    sub = claims.get("sub")
    if not sub:
        raise HTTPException(401, "The participant session is invalid or expired.")

    try:
        user_uuid = UUID(str(sub))
    except (ValueError, TypeError):
        raise HTTPException(401, "The participant session is invalid or expired.")

    header = _jwt_header(raw_token) or {}
    kid = header.get("kid")
    alg = header.get("alg")

    authenticated: AuthenticatedUser | None = None
    upstream_retryable = False

    # Layer 2: Fast Cryptographic Verification (Local public key)
    if kid == DEFAULT_JWK["kid"] and alg == "ES256" and _DEFAULT_PUBLIC_KEY is not None:
        try:
            payload = jwt.decode(
                raw_token,
                _DEFAULT_PUBLIC_KEY,
                algorithms=["ES256"],
                audience="authenticated",
            )
            authenticated = AuthenticatedUser(id=UUID(str(payload["sub"])), email=payload.get("email"))
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(401, "The participant session is invalid or expired.") from exc
        except jwt.InvalidTokenError:
            authenticated = None

    # Layer 2b: PyJWKClient for rotated or alternate keys
    if authenticated is None and kid:
        try:
            jwks_url = str(settings.supabase_jwks_url or f"{normalized_url}/auth/v1/.well-known/jwks.json")
            jwk_client = _get_jwk_client(jwks_url)
            signing_key = jwk_client.get_signing_key_from_jwt(raw_token)
            payload = jwt.decode(
                raw_token,
                signing_key.key,
                algorithms=["ES256", "RS256", "HS256"],
                audience="authenticated",
            )
            authenticated = AuthenticatedUser(id=UUID(str(payload["sub"])), email=payload.get("email"))
        except jwt.ExpiredSignatureError as exc:
            raise HTTPException(401, "The participant session is invalid or expired.") from exc
        except Exception:
            authenticated = None

    # Layer 3: Remote Supabase Auth Client (GoTrue API)
    if authenticated is None:
        try:
            client = _auth_client(
                normalized_url,
                settings.supabase_anon_key.get_secret_value(),
            )
            response = client.auth.get_user(raw_token)
            user = response.user
            if user:
                authenticated = AuthenticatedUser(id=UUID(str(user.id)), email=user.email)
        except HTTPException:
            raise
        except (AuthInvalidCredentialsError, AuthInvalidJwtError, AuthSessionMissingError) as exc:
            raise HTTPException(401, "The participant session is invalid or expired.") from exc
        except AuthRetryableError as exc:
            upstream_retryable = True
            logger.warning("Supabase Auth API is temporarily unavailable: %s", exc)
        except AuthApiError as exc:
            if exc.status in {400, 401, 403}:
                raise HTTPException(401, "The participant session is invalid or expired.") from exc
            upstream_retryable = True
            logger.warning("Supabase Auth API returned retryable status: %s", exc.status)
        except Exception as exc:
            upstream_retryable = True
            logger.warning("Supabase Auth client connection failed: %s", exc)

    # Layer 4: Authoritative Database Fallback (auth.users)
    if authenticated is None:
        authenticated = _verify_user_in_db(user_uuid, settings)

    # Final evaluation: If all verification mechanisms rejected the token
    if authenticated is None:
        if upstream_retryable:
            raise HTTPException(503, "Authentication is temporarily unavailable.")
        raise HTTPException(401, "The participant session is invalid or expired.")

    # Cache successful verification
    if use_cache:
        now = time.time()
        ttl_deadline = now + settings.auth_token_cache_ttl_seconds
        jwt_exp = _jwt_expiry_epoch(raw_token)
        effective_exp = min(ttl_deadline, jwt_exp - 2.0) if jwt_exp is not None else ttl_deadline
        if effective_exp > now:
            with _token_cache_lock:
                _token_cache[cache_digest] = (authenticated, effective_exp)
                _token_cache.move_to_end(cache_digest)
                if len(_token_cache) > _TOKEN_CACHE_MAX:
                    expired_keys = [k for k, (_, exp_ts) in _token_cache.items() if exp_ts <= now]
                    for k in expired_keys:
                        _token_cache.pop(k, None)
                while len(_token_cache) > _TOKEN_CACHE_MAX:
                    _token_cache.popitem(last=False)

    return authenticated
