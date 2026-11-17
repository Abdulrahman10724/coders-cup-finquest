# FinQuest competition API

Python 3.13 is tested for the API. FastAPI provides verified participant identity, team,
round, challenge, dataset, draft/final submission, private upload, and story-event
endpoints. Phase 4 Step A adds a durable Python-execution API and an independent,
fail-closed Docker worker. See `docs/EXECUTION_ENGINE.md`; the frontend runner remains
disconnected until Step B.

## Run locally

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements-lock.txt
.venv/Scripts/python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Health is at `http://127.0.0.1:8000/api/v1/health`; local OpenAPI is at `/docs`.
Competition routes require `Authorization: Bearer <Supabase access token>`.

Settings read the root `.env` and `.env.local`, then `backend/.env` and
`backend/.env.local`. On Vercel the API runs as the serverless function
`api/index.py` (see the root README for deployment). The modern
`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SECRET_KEY` names are
accepted alongside legacy aliases. Keep the database URL and secret key on the
server only.

## Database and sample content

Use the direct or Session pooler port 5432 URI from Supabase Connect. The guarded
runner verifies the project target, requires TLS, locks concurrent runs, records
checksums, applies migrations atomically, and runs schema/security assertions.

```powershell
.venv/Scripts/python.exe -m scripts.migrate --check
.venv/Scripts/python.exe -m scripts.migrate --apply
.venv/Scripts/python.exe -m scripts.migrate --apply --seed-development
.venv/Scripts/python.exe -m scripts.seed_assets
```

The seed flags require `APP_ENV=development`. `seed_assets` uploads the tracked
CSV to the private dataset bucket and verifies its downloaded checksum.

Create a confirmed development participant without putting the password in shell
history:

```powershell
.venv/Scripts/python.exe -m scripts.provision_participant --email participant@example.com --display-name "Ada" --team-id 10000000-0000-0000-0000-000000000001
```

Then copy the project URL and publishable key to the root `.env.local` using
the names in the root `.env.example`.

## Round 3 unified scoring

Participant score APIs:

- `GET /api/v1/round-3/score-summary`
- `GET /api/v1/round-3/score-breakdown`

Organizer APIs under `/api/v1/admin/round-3/` manage placeholder Round 1/2 points,
scoring thresholds, and recalculation. See `../docs/ROUND3_UNIFIED_SCORING.md` and
`../docs/ROUND3_SCORING_CONFIGURATION.md`.

Apply the unified scoring migration with the guarded runner (never apply blindly to
production):

```powershell
.venv/Scripts/python.exe -m scripts.migrate --check
.venv/Scripts/python.exe -m scripts.migrate --apply
```

## Verify

```powershell
.venv/Scripts/python.exe -m pytest -q
.venv/Scripts/python.exe -m pytest -q tests/test_round3_unified_scoring.py tests/test_round3_unified_scoring_migration.py tests/test_shared_liquidity.py
```

The API uses psycopg request transactions for authoritative data, Supabase Auth
verification for bearer tokens, and a server-only Storage client. Participant
code never runs inside the API process. Build the pinned sandbox image and start the
independent worker as described in `docs/EXECUTION_ENGINE.md`.
