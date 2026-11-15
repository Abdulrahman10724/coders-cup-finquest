# FinQuest architecture

## Runtime boundaries

The Next.js App Router application lives in `Finquest_Frontend/frontend`, FastAPI
in `Finquest_backend`, and versioned PostgreSQL/Storage setup in
`Finquest_backend/supabase`. The separate `visualized frontend` remains isolated.

```text
Browser → Next.js UI → FastAPI /api/v1 → Supabase PostgreSQL / private Storage
        ↘ Supabase Auth session      ↗ verified access token
```

FastAPI verifies each bearer token through Supabase Auth, loads team membership
from PostgreSQL, and derives authorization from server data. The browser never
supplies a trusted team ID, role, status, deadline, score, or file path. Each API
request uses one database transaction. Dataset preview/download and evidence
upload use a server-only Storage credential after database authorization.

## Frontend

Public `/` and `/story` preserve the Phase 2 experience. `/login` uses Supabase
password auth. A protected route group provides `/dashboard`, `/rounds`,
`/challenges`, `/datasets`, `/submissions`, `/messages`, and `/team`. Next.js 16
`proxy.ts` refreshes auth cookies and the participant layout rejects absent claims.

The central palette is `src/styles/tokens.css`; feature CSS consumes semantic
variables. Cinzel carries identity and Inter carries dense workspace content.
The layout uses a ledger-like left navigation, command rail, mission dossier,
vault state, and Owl Dispatch rather than repeated generic cards. Motion is
restricted to transform/opacity reveals and respects reduced motion.

The dataset explorer requests at most 100 records per API call (25 in the UI).
The visible tab polls story/round state every 30 seconds. Countdown time is based
on backend time returned with participant identity.

## Database and security

Migrations define profiles, teams/members, rounds, challenges, file metadata,
recoverable drafts, immutable finalized submissions, story events/read receipts,
audit logs, indexes, status constraints, and RLS. Participant SELECT policies are
team-scoped; browser mutation grants remain closed. Organizer roles stay in the
private schema. Published/released timing is checked again in repository methods.

Finalization locks the team/challenge key, verifies the round deadline, assigns
the next version, copies draft file metadata, writes an audit record, and deletes
the draft in one transaction. A client-generated idempotency key returns the same
submission on retry. Files remain private and are validated by extension, MIME,
size, signature/structure, and encoding.

## Round 3 scoring boundary

Asset Liquidation and Borrower Recovery remain independent desks sharing
`round3_financial_states`. Unified competition points are assembled in
`app/round3/scoring/` from authoritative evaluation/score rows plus placeholder
Round 1/2 points. See `docs/ROUND3_INTEGRATION_ARCHITECTURE.md`.

## Future boundary

Phase 4 should add Monaco as an editor only, a durable execution queue, isolated
workers with strict resource/network/filesystem limits, execution records,
participant-safe logs/artifacts, and structured evaluation. Participant code
must never execute in FastAPI or Next.js.
