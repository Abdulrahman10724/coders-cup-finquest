# FinQuest core competition frontend

A desktop-first Gringotts competition application with the public entrance and
six-scene story plus Supabase sign-in, participant dashboard, rounds, challenge
dossiers, dataset explorer, submissions, Owl Dispatch, and team identity.

## Run locally

Node 22.22+ is recommended. Copy `.env.example` to `.env.local`, then add the
Supabase project URL and publishable key. Never put a secret/service key in a
`NEXT_PUBLIC_` variable. The API defaults to `http://127.0.0.1:8000/api/v1`.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open `http://localhost:3000`. Public routes are `/` and `/story`; `/login` starts
the participant flow. Protected routes are `/dashboard`, `/rounds`, `/challenges`,
`/datasets`, `/submissions`, `/messages`, and `/team`. Supabase and FastAPI are
required for participant routes; the public introduction remains independently
renderable.

## Verify

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:db
npm.cmd run build
```

The browser tests cover the opening interaction and reduced motion. The embedded
PostgreSQL suite executes all migrations and both development seeds, then checks
team isolation, release visibility, denied writes, constraints, and suspension.
It does not replace a hosted Auth and Storage integration test.

## Design and architecture

The authoritative palette and semantic tokens live in `src/styles/tokens.css`.
Cinzel and Inter are served locally. The public landing/story are statically
rendered; protected pages are dynamic. The participant shell uses a verified
Supabase session, backend-derived team/round state, a server-synchronized timer,
and a lightweight 30-second visible-tab refresh for messages and round state.
Motion is limited to meaningful reveals and respects reduced-motion preferences.

Dataset preview requests fixed-size backend pages and never loads the full file.
Draft save, evidence upload, finalization, read receipts, sign-out, and secure
downloads call real APIs. Python execution, financial simulation, leaderboards,
and organizer controls remain future phases.

See root `docs/ARCHITECTURE.md`, `docs/PROGRESS.md`, and the backend README.
