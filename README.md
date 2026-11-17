# FinQuest — Coders Cup competition

A desktop-first Gringotts competition app: a Next.js 16 frontend and a FastAPI backend,
deployed together as **one Vercel project**. Supabase provides Auth, Postgres and Storage.

## Repository layout

```
/                       Next.js app (App Router) — deployed by Vercel's Next.js builder
├─ src/                 pages, components, features, lib
├─ public/              static assets, incl. the in-browser Python runtime (/pyodide)
├─ api/index.py         Vercel Python serverless function -> FastAPI ASGI app
├─ backend/             FastAPI package (app/), scripts, Supabase migrations, tests
├─ competition-content/ round content read by the API at runtime
├─ requirements.txt     Python runtime deps installed by Vercel for api/index.py
├─ vercel.json          routes /api/v1/* to the Python function
├─ docs/                architecture, round docs, docs/reports (implementation reports),
│                        docs/screenshots
└─ archive/             old prototypes and one-off scripts, kept for reference only
```

Requests flow like this:

| Path | Served by |
|---|---|
| `/`, `/login`, `/dashboard`, … | Next.js (Vercel Node functions / static) |
| `/api/v1/*` | `api/index.py` → FastAPI (`backend/app/main.py`) |
| `/pyodide/*`, `/assets/*` | Static files from `public/` |

The browser calls the API on the same origin (`/api/v1`), so no CORS setup is needed.

## Run locally

Needs Node 22+ and Python 3.12+.

```powershell
npm ci
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt
copy .env.example .env.local   # then fill in the Supabase values
```

Run the two dev servers in separate terminals:

```powershell
.venv/Scripts/python.exe -m uvicorn --app-dir backend app.main:app --reload --reload-dir backend --port 8000
npm run dev
```

(`npm run dev:api` runs the same uvicorn command with whichever `python` is on PATH.)

Open http://localhost:3000. `next dev` forwards `/api/v1/*` to uvicorn on port 8000
(override with `LOCAL_API_ORIGIN`). Both servers read the root `.env.local`; the
backend also still reads `backend/.env` and `backend/.env.local`.

## Deploy to Vercel

1. Import the repository in Vercel. Leave **Root Directory** empty (repo root); the
   framework preset is Next.js. `vercel.json` adds the Python function.
2. Add environment variables (Project Settings → Environment Variables):

   | Variable | Notes |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser |
   | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | server only |
   | `DATABASE_URL` | Supabase **transaction pooler** URI (port **6543**) |
   | `APP_ENV` | `production` |
   | `ALLOWED_ORIGINS` | e.g. `["https://your-app.vercel.app"]` (only matters for cross-origin callers) |
   | `DB_POOL_MAX_SIZE` | optional, default 5 per function instance |

   `NEXT_PUBLIC_API_BASE_URL` can stay unset (defaults to `/api/v1`).
3. Run database migrations from your machine (they need a port-5432 URI, not the pooler):

   ```powershell
   .venv/Scripts/python.exe -m scripts.migrate --check   # run inside backend/
   .venv/Scripts/python.exe -m scripts.migrate --apply
   ```
4. Deploy. Check `https://<deployment>/api/v1/health`.

### Serverless notes

- **Database:** each function instance keeps a small psycopg pool (min 0, max 5).
  With the transaction pooler (port 6543), prepared statements and session
  startup options are disabled automatically. Override with
  `DB_DISABLE_PREPARED_STATEMENTS=true|false`.
- **Time-up auto-submit:** on Vercel the sweep runs inline in the polling request that
  first sees the deadline pass (background threads can be frozen after a response).
  It is idempotent and guarded by a Postgres advisory lock.
- **Rate limits** in the API are per function instance, not global.
- **Round 1 Python workbench** runs in the browser (Pyodide). The server fallback
  (`/api/v1/executions/workbench-run`) runs in the function with `SANDBOX_ENGINE=local`
  and scratch files under `/tmp`.
- **Durable execution queue** (`POST /api/v1/executions` + `backend/scripts/execution_worker.py`)
  needs the Docker worker, which cannot run on Vercel. Host it elsewhere if needed.
- **Request body limit** on Vercel functions is 4.5 MB (affects evidence uploads).
- **Preview deployments with Deployment Protection:** server-side auth checks call the
  API on the same deployment. Enable "Protection Bypass for Automation" so
  `VERCEL_AUTOMATION_BYPASS_SECRET` is set and those calls are not blocked.

## Verify

```powershell
npm run lint
npm run typecheck
npm test
npm run test:db
npm run build
cd backend; ../.venv/Scripts/python.exe -m pytest -q
```

See `backend/README.md`, `docs/FRONTEND.md`, and `docs/` (implementation reports live in
`docs/reports/`).
