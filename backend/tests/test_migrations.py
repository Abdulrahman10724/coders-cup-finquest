from dataclasses import replace

import pytest

from app.core.config import Settings
from scripts.migrate import (
    MigrationError, connection_options, load_migrations, pending_migrations,
    transaction_body,
)


def config(uri=None, **kwargs):
    return Settings(_env_file=None, SUPABASE_URL="https://testproject.supabase.co",
                    database_url=uri, **kwargs)


def test_local_env_and_modern_keys_override_legacy(tmp_path):
    base = tmp_path / ".env"
    local = tmp_path / ".env.local"
    base.write_text("PUBLIC_SUPABASE_URL=https://old.supabase.co\nSUPABASE_ANON_KEY=old\n")
    local.write_text("SUPABASE_URL=https://new.supabase.co\nSUPABASE_PUBLISHABLE_KEY=publishable\nSUPABASE_SECRET_KEY=secret-test-value\nDATABASE_URL=private-test-uri\n")
    settings = Settings(_env_file=(base, local))
    assert settings.supabase_url.host == "new.supabase.co"
    assert settings.supabase_anon_key.get_secret_value() == "publishable"
    assert settings.supabase_service_role_key.get_secret_value() == "secret-test-value"
    assert "secret-test-value" not in repr(settings)
    assert "private-test-uri" not in repr(settings)


@pytest.mark.parametrize("host,user", [
    ("db.testproject.supabase.co", "postgres"),
    ("aws-0-test.pooler.supabase.com", "postgres.testproject"),
])
def test_connection_accepts_matching_project_and_enforces_tls(host, user):
    options = connection_options(config(f"postgresql://{user}:pass%40word@{host}:5432/postgres"))
    assert options["password"] == "pass@word"
    assert options["sslmode"] == "require"
    assert options["connect_timeout"] == 15


@pytest.mark.parametrize("uri", [
    None,
    "postgresql://postgres:YOUR_DATABASE_PASSWORD@db.testproject.supabase.co:5432/postgres",
    "postgresql://postgres:password@db.otherproject.supabase.co:5432/postgres",
    "postgresql://postgres:password@db.testproject.supabase.co:6543/postgres",
    "postgresql://postgres:password@db.testproject.supabase.co:5432/postgres?sslmode=disable",
    "postgresql://postgres:password@db.testproject.supabase.co:5432/postgres?hostaddr=127.0.0.1",
])
def test_unsafe_or_incomplete_connections_rejected(uri):
    with pytest.raises(MigrationError):
        connection_options(config(uri))


def test_transaction_wrapper_preserves_function_blocks():
    body = "do $$ begin perform 1; end; $$;"
    assert transaction_body(f"-- migration\nbegin;\n{body}\ncommit;\n") == body
    with pytest.raises(MigrationError):
        transaction_body(body)


def test_real_files_and_checksum_drift():
    migrations = load_migrations()
    assert len(migrations) >= 19
    assert any(
        migration.version == "20261115000200"
        and migration.name == "allow_underscores_team_login_id"
        for migration in migrations
    )
    assert pending_migrations(migrations, {}) == migrations
    history = {m.version: m.checksum for m in migrations}
    assert pending_migrations(migrations, history) == []
    changed = [replace(migrations[0], checksum="edited"), *migrations[1:]]
    with pytest.raises(MigrationError, match="changed"):
        pending_migrations(changed, history)
    with pytest.raises(MigrationError, match="older"):
        pending_migrations(migrations, {migrations[1].version: migrations[1].checksum})
    with pytest.raises(MigrationError, match="missing"):
        pending_migrations(migrations, {"20990101000000": "unknown"})
