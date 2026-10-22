# FinQuest API foundation

Python 3.13 is tested. Only process health is implemented in this session.
No code execution, auth bypass, competition write endpoints or pretend database
connection is provided. Architectural boundaries are documented under `app/`.

From this directory in PowerShell:

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements-lock.txt
.venv/Scripts/python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Health: `http://127.0.0.1:8000/api/v1/health`
Local API docs: `http://127.0.0.1:8000/docs`

```powershell
.venv/Scripts/python.exe -m pytest -q
```

`requirements-lock.txt` records the tested development environment, including
tests. `requirements.txt` is the runtime dependency input; `requirements-dev.txt`
adds test tooling. Regenerate the lock after intentional dependency upgrades.

Settings read the existing root `.env`, then this directory's `.env` and `.env.local`.
Process environment takes precedence. Both `PUBLIC_SUPABASE_URL` (existing name)
and `SUPABASE_URL` are accepted. Keys use `SecretStr` and are never returned by
health. Modern `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` are accepted,
alongside the legacy key names. CORS permits explicit local frontend origins.

For database migrations, add `DATABASE_URL` to `.env.local` using the direct or
session-pooler PostgreSQL URI from Supabase's Connect dialog, with the database
password URL-encoded. The API keys cannot run schema migrations.

```powershell
.venv/Scripts/python.exe -m scripts.migrate --check
.venv/Scripts/python.exe -m scripts.migrate --apply
.venv/Scripts/python.exe -m scripts.migrate --check
```

The command checks the project target, tracks checksums, applies pending SQL in
one transaction and verifies RLS/storage before committing. It refuses existing
FinQuest tables without migration history. Demo data requires the explicit
`--seed-development` flag with `--apply` and `APP_ENV=development`.
See [database setup](supabase/README.md). The HTTP health route remains a process
check; it does not claim database connectivity. The Supabase SDK is installed for
future application data access; SQL migrations use psycopg.

Production disables API docs. Deployment, JWT verification, credentialed
services and isolated workers must be completed before real competition use.
