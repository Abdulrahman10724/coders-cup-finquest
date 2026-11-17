import time
from uuid import uuid4
import pytest
from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
import jwt
from cryptography.hazmat.primitives.asymmetric import ec

from app.core.config import Settings
from app.core.security import (
    DEFAULT_JWK,
    AuthenticatedUser,
    clear_verified_token_cache,
    get_current_user,
    _jwt_claims,
    _jwt_header,
)


def get_test_settings(**kwargs) -> Settings:
    defaults = {
        "_env_file": None,
        "app_env": "test",
        "supabase_url": "https://test.supabase.co",
        "supabase_anon_key": "test-anon-key-secret",
    }
    defaults.update(kwargs)
    return Settings(**defaults)


@pytest.fixture(autouse=True)
def clean_cache():
    clear_verified_token_cache()
    yield
    clear_verified_token_cache()


def test_missing_credentials_raises_401():
    settings = get_test_settings()
    with pytest.raises(HTTPException) as exc_info:
        get_current_user(None, settings)
    assert exc_info.value.status_code == 401


def test_malformed_token_raises_401():
    settings = get_test_settings()
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials="not-a-valid-jwt")
    with pytest.raises(HTTPException) as exc_info:
        get_current_user(creds, settings)
    assert exc_info.value.status_code == 401


def test_expired_token_raises_401():
    settings = get_test_settings()
    user_id = str(uuid4())
    priv_key = ec.generate_private_key(ec.SECP256R1())
    payload = {
        "sub": user_id,
        "email": "expired@example.com",
        "exp": time.time() - 3600,
        "aud": "authenticated",
    }
    expired_token = jwt.encode(payload, priv_key, algorithm="ES256", headers={"kid": DEFAULT_JWK["kid"]})
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=expired_token)
    with pytest.raises(HTTPException) as exc_info:
        get_current_user(creds, settings)
    assert exc_info.value.status_code == 401


def test_database_fallback_verifies_user(monkeypatch):
    settings = get_test_settings()
    user_id = uuid4()
    priv_key = ec.generate_private_key(ec.SECP256R1())
    payload = {
        "sub": str(user_id),
        "email": "fallback@example.com",
        "exp": time.time() + 3600,
        "aud": "authenticated",
    }
    # Token signed with a random key that won't match DEFAULT_JWK
    token = jwt.encode(payload, priv_key, algorithm="ES256", headers={"kid": "unknown-kid"})
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    # Mock _verify_user_in_db to simulate finding the active user in postgres
    monkeypatch.setattr(
        "app.core.security._verify_user_in_db",
        lambda uid, s: AuthenticatedUser(id=uid, email="fallback@example.com") if uid == user_id else None,
    )

    user = get_current_user(creds, settings)
    assert user.id == user_id
    assert user.email == "fallback@example.com"


def test_token_cache_reuses_verified_user(monkeypatch):
    settings = get_test_settings(app_env="development", auth_token_cache_ttl_seconds=60)
    user_id = uuid4()
    priv_key = ec.generate_private_key(ec.SECP256R1())
    payload = {
        "sub": str(user_id),
        "email": "cached@example.com",
        "exp": time.time() + 3600,
        "aud": "authenticated",
    }
    token = jwt.encode(payload, priv_key, algorithm="ES256", headers={"kid": "unknown-kid"})
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

    call_count = 0

    def mock_db_check(uid, s):
        nonlocal call_count
        call_count += 1
        return AuthenticatedUser(id=uid, email="cached@example.com")

    monkeypatch.setattr("app.core.security._verify_user_in_db", mock_db_check)

    # First call - verifies and populates cache
    user1 = get_current_user(creds, settings)
    assert user1.id == user_id
    assert call_count == 1

    # Second call - served from cache!
    user2 = get_current_user(creds, settings)
    assert user2.id == user_id
    assert call_count == 1  # Not called again
