# Database preparation

SQL files and verification live here. Remote deployment status is recorded in
`../../docs/PROGRESS.md`; the presence of these files is not proof of deployment.
The project API URL and API keys cannot run SQL schema migrations.

## Apply from backend code (recommended for this checkout)
In `Finquest_backend/.env.local`, set `SUPABASE_URL` and `DATABASE_URL` using the
PostgreSQL URI from Supabase → Connect. Use direct or session-pooler port 5432;
URL-encode the database password. Direct connections normally require IPv6;
use the actual Session pooler host shown in Connect when IPv6 is unavailable.
Do not commit credentials or put them in command arguments.

From `Finquest_backend` in PowerShell:

```powershell
.venv/Scripts/python.exe -m pip install -r requirements-lock.txt
.venv/Scripts/python.exe -m scripts.migrate --check
.venv/Scripts/python.exe -m scripts.migrate --apply
.venv/Scripts/python.exe -m scripts.migrate --check
```

The runner verifies the target against `SUPABASE_URL`, requires TLS, locks
concurrent migration runs, applies all pending files atomically, and verifies
schema/security before commit. Checksums and versions are stored in
`private.finquest_schema_migrations`. Repeated runs skip unchanged migrations.
Existing FinQuest tables without this history are rejected for reconciliation.
This history is separate from Supabase CLI history: do not mix runners or
manually applied SQL without reconciling the schema and histories first.

Demo teams and locked rounds are optional:

```powershell
# Development database only, with APP_ENV=development:
.venv/Scripts/python.exe -m scripts.migrate --apply --seed-development
```

## Alternative: apply from Supabase SQL Editor
Sign in to the intended project with an authorized organizer account. Run, in order:

1. `migrations/20261022000100_initial_schema.sql`
2. `migrations/20261022000200_rls_and_storage.sql`
3. `migrations/20261022000300_phase3_competition.sql`
4. For development only, `seed/development.sql` and `seed/phase3_development.sql`

Each file contains its own transaction. Do not run the development seed in a
live competition. No passwords, auth accounts, memberships, challenge answers or
competition deadlines are seeded. Re-running the seed preserves existing rows.

## Apply with psql
From `Finquest_backend`, use PostgreSQL's password prompt (do not put passwords
in shell history). Replace HOST with the direct database or session pooler host
and USER with the database user shown by Supabase's Connect dialog:

```powershell
psql "host=HOST port=5432 dbname=postgres user=USER sslmode=require" -W -v ON_ERROR_STOP=1 -f supabase/migrations/20261022000100_initial_schema.sql
psql "host=HOST port=5432 dbname=postgres user=USER sslmode=require" -W -v ON_ERROR_STOP=1 -f supabase/migrations/20261022000200_rls_and_storage.sql
psql "host=HOST port=5432 dbname=postgres user=USER sslmode=require" -W -v ON_ERROR_STOP=1 -f supabase/migrations/20261022000300_phase3_competition.sql
# Development database only:
psql "host=HOST port=5432 dbname=postgres user=USER sslmode=require" -W -v ON_ERROR_STOP=1 -f supabase/seed/development.sql
psql "host=HOST port=5432 dbname=postgres user=USER sslmode=require" -W -v ON_ERROR_STOP=1 -f supabase/seed/phase3_development.sql
```

## Verify after applying
Run `tests/verify-schema.sql` as the database operator. It checks the foundation
table count, RLS and private bucket settings; it throws on a missing protection.
After development seeding, run `python -m scripts.seed_assets` from the backend
to upload and checksum-verify the tracked sample CSV. SQL metadata alone does not
create the Storage object.

Local migration and RLS verification is available without server credentials:
run `npm.cmd run test:db` in `Finquest_Frontend/frontend`. This uses PGlite's
embedded PostgreSQL with minimal Supabase auth/storage schema stubs. It is not a
substitute for testing actual Supabase JWTs, signed URLs and file delivery.

The `private` schema must not appear in the API's exposed schemas. Participant
and staff reads use RLS; browser mutations are denied. A server-only service
credential is reserved for later authorized endpoints. It must never be used
to make missing authentication or incorrect policies appear to work.

Only a database operator can assign an existing auth user to a team or insert
an organizer role in `private.organizer_roles`. No public self-promotion function
exists. A future application migration will add mutation functions alongside
their authorization, deadline, validation and concurrency tests.

Private datasets are released using the metadata's visibility field and an
open/closed round. The Storage SELECT policy joins that RLS-filtered metadata;
knowing a path does not authorize access. Uploads are accepted only through
FastAPI after team, deadline, size, extension, content signature, and encoding/
structure validation. Finalization copies file metadata into immutable history
inside the database transaction.

References: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security),
[Storage access control](https://supabase.com/docs/guides/storage/security/access-control),
[migration workflow](https://supabase.com/docs/guides/local-development/database-migrations).
