"""Apply tracked SQL files atomically. Run from backend: python -m scripts.migrate --apply."""
import argparse
from dataclasses import dataclass
import hashlib
from pathlib import Path
import re
import sys

import psycopg
from psycopg.conninfo import conninfo_to_dict

from app.core.config import Settings

SQL_ROOT = Path(__file__).resolve().parents[1] / "supabase"
HISTORY = "private.finquest_schema_migrations"
LOCK_ID = 5066078347


class MigrationError(Exception):
    """Messages are controlled text and never include connection credentials."""


@dataclass(frozen=True)
class Migration:
    version: str
    name: str
    checksum: str
    body: str


def transaction_body(source: str) -> str:
    """Remove only file-level BEGIN/COMMIT; retain PL/pgSQL blocks unchanged."""
    opening = re.match(r"(?:\s|--[^\n]*(?:\n|$))*begin;\s*", source, re.IGNORECASE)
    closing = re.search(r"\s*commit;\s*\Z", source, re.IGNORECASE)
    if not opening or not closing or opening.end() >= closing.start():
        raise MigrationError("SQL file must contain an outer BEGIN/COMMIT transaction.")
    return source[opening.end():closing.start()]


def load_migrations(root: Path = SQL_ROOT) -> list[Migration]:
    result = []
    for path in sorted((root / "migrations").glob("*.sql")):
        match = re.fullmatch(r"(\d{14})_(.+)\.sql", path.name)
        if not match:
            raise MigrationError("Migration filename must start with a 14-digit version.")
        source = path.read_text(encoding="utf-8-sig")
        result.append(Migration(match[1], match[2], hashlib.sha256(source.encode()).hexdigest(), transaction_body(source)))
    if not result or len({m.version for m in result}) != len(result):
        raise MigrationError("Missing migrations or duplicate migration versions.")
    return result


def connection_options(settings: Settings) -> dict[str, str | int]:
    if not settings.database_url:
        raise MigrationError("DATABASE_URL is missing. Add a PostgreSQL connection URI to Finquest_backend/.env.local; API keys cannot run migrations.")
    try:
        options = conninfo_to_dict(settings.database_url.get_secret_value())
    except psycopg.Error:
        raise MigrationError("DATABASE_URL is invalid. URL-encode special characters in the database password.") from None
    host = options.get("host", "")
    if not host or "," in host or options.get("hostaddr") or options.get("service"):
        raise MigrationError("Use one explicit PostgreSQL host without hostaddr or service overrides.")
    if not options.get("password") or options["password"] in {"YOUR_DATABASE_PASSWORD", "URL_ENCODED_PASSWORD", "[YOUR-PASSWORD]"}:
        raise MigrationError("Replace the database-password placeholder in DATABASE_URL.")
    if options.get("port", "5432") != "5432":
        raise MigrationError("Use a direct or session-pooler connection on port 5432 for migrations.")
    if not settings.supabase_url:
        raise MigrationError("SUPABASE_URL is required to verify the migration target.")
    project_host = settings.supabase_url.host or ""
    if not re.fullmatch(r"[a-z0-9]+\.supabase\.co", project_host):
        raise MigrationError("This command expects the project's standard SUPABASE_URL.")
    project_ref = project_host.split(".")[0]
    direct = host == f"db.{project_ref}.supabase.co" and options.get("user") == "postgres"
    pooler = host.endswith(".pooler.supabase.com") and options.get("user") == f"postgres.{project_ref}"
    if not (direct or pooler):
        raise MigrationError("DATABASE_URL does not match the project in SUPABASE_URL.")
    if options.get("dbname") != "postgres":
        raise MigrationError("Use the project's postgres database.")
    mode = options.get("sslmode", "require")
    if mode not in {"require", "verify-ca", "verify-full"}:
        raise MigrationError("DATABASE_URL must require TLS (sslmode=require or verify-full).")
    options.update(sslmode=mode, connect_timeout=15, application_name="finquest-migrations", options="-c statement_timeout=60000 -c lock_timeout=10000")
    return options


def pending_migrations(migrations: list[Migration], history: dict[str, str]) -> list[Migration]:
    known = {m.version: m for m in migrations}
    if history.keys() - known.keys():
        raise MigrationError("Database contains migration versions missing from this checkout.")
    for version, checksum in history.items():
        if known[version].checksum != checksum:
            raise MigrationError(f"Applied migration {version} changed. Restore it and add a new migration instead.")
    pending = [m for m in migrations if m.version not in history]
    if history and pending and min(m.version for m in pending) < max(history):
        raise MigrationError("Refusing to apply an older migration after a newer version.")
    return pending


def run(settings: Settings, *, apply: bool, seed: bool = False, root: Path = SQL_ROOT) -> list[str]:
    if seed and (not apply or settings.app_env != "development"):
        raise MigrationError("Development seed requires --apply and APP_ENV=development.")
    migrations = load_migrations(root)
    messages = []
    with psycopg.connect(**connection_options(settings)) as conn:
        if not apply:
            conn.execute("set transaction read only")
        else:
            conn.execute("select pg_advisory_xact_lock(%s)", (LOCK_ID,))
        exists = conn.execute("select to_regclass(%s)", (HISTORY,)).fetchone()[0]
        history = dict(conn.execute(f"select version, checksum from {HISTORY}").fetchall()) if exists else {}
        pending = pending_migrations(migrations, history)
        if not history:
            # Fail closed on manual/partial installs; never overwrite existing tables.
            tables = re.findall(r"create table ((?:public|private)\.\w+)", "\n".join(m.body for m in migrations), re.IGNORECASE)
            collisions = [table for table in tables if conn.execute("select to_regclass(%s)", (table,)).fetchone()[0]]
            if collisions:
                raise MigrationError("Existing FinQuest tables have no migration history. Stop for schema reconciliation; no tables were overwritten.")
        if not apply:
            messages.append(f"Read-only check: {len(history)} applied, {len(pending)} pending migrations.")
            if not pending:
                conn.execute((root / "tests" / "verify-schema.sql").read_text(encoding="utf-8-sig"))
                messages.append("Existing schema verification passed.")
        else:
            if not exists:
                conn.execute(f"""create schema if not exists private;
                    create table {HISTORY} (
                      version text primary key, name text not null, checksum text not null,
                      applied_at timestamptz not null default now()
                    );
                    alter table {HISTORY} enable row level security;
                    revoke all on {HISTORY} from public, anon, authenticated;""")
            for migration in pending:
                conn.execute(migration.body)
                conn.execute(f"insert into {HISTORY}(version, name, checksum) values (%s,%s,%s)",
                             (migration.version, migration.name, migration.checksum))
                messages.append(f"Applied {migration.version}_{migration.name}.")
            if seed:
                seed_files = sorted((root / "seed").glob("*.sql"))
                for seed_file in seed_files:
                    conn.execute(transaction_body(seed_file.read_text(encoding="utf-8-sig")))
                messages.append(f"Development seed applied ({len(seed_files)} files).")
            conn.execute((root / "tests" / "verify-schema.sql").read_text(encoding="utf-8-sig"))
            messages.append("Schema and security assertions passed; transaction committed.")
    # Only report success after psycopg's context commits successfully.
    return messages


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="Read-only connection and migration status")
    mode.add_argument("--apply", action="store_true", help="Apply pending migrations atomically and verify")
    parser.add_argument("--seed-development", action="store_true", help="Explicitly include demo data")
    args = parser.parse_args()
    try:
        for message in run(Settings(), apply=args.apply, seed=args.seed_development):
            print(message)
        return 0
    except MigrationError as exc:
        print(str(exc), file=sys.stderr)
    except psycopg.Error as exc:
        code = exc.sqlstate or "connection_error"
        print(f"Database operation failed ({code}). No success is claimed; changes in an uncommitted transaction roll back. Check connectivity/IPv6, password, and database permissions. Connection details are intentionally omitted.", file=sys.stderr)
    except Exception:
        print("Migration command failed. Check configuration and local SQL files. Sensitive error details are omitted.", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
