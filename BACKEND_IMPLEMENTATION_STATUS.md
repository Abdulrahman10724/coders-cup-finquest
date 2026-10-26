# FinQuest Backend Implementation Status

**Updated:** 2026-10-26
**Backend:** `Finquest_backend`

> **Phase 5A/5B addendum:** The older Round 2 “missing” statements later in this audit predate Phase 5. Round 2 now has content publication, versioned financial scenarios, revision-safe drafts, immutable/idempotent final loan contracts, Round 3 baseline handoff, and nine protected treasury investigation tool APIs. The Phase 5C frontend consumes these APIs. Hosted migration/content publication and authenticated hosted verification remain pending; no future-outcome lending simulation or automatic borrower scoring was added. See `PHASE_5A_IMPLEMENTATION_REPORT.md`, `PHASE_5B_IMPLEMENTATION_REPORT.md`, and `PHASE_5C_IMPLEMENTATION_REPORT.md`.

## Verification boundary

- **Verified locally:** 73 pytest tests pass for the existing API, execution contracts, Phase 5A finance, Phase 5B treasury tools, authorization rules, queue claiming, dataset integrity, fail-closed runtime handling, artifact authorization, hardened container command construction, bounded output, and safe startup diagnostics. Five tests skip because their required Docker/Windows capabilities are unavailable to the test process.
- **Verified in embedded PostgreSQL:** 13 migration, schema, RLS, isolation, concurrency, state-transition, immutability, and repeatability checks pass with all five tracked migrations.
- **Hosted Supabase:** all five tracked migrations are applied (`5 applied, 0 pending`) and the schema/security assertions pass.
- **Execution deployment boundary:** Docker Desktop and the pinned image were visible to the normal user session, and a worker previously reported `ready`. The first authenticated queue-to-worker probe reached the worker but failed during sandbox startup. The currently observed worker heartbeat is stale and reports `unavailable`; API and worker processes must be restarted with the current code before repeating the probe.
- **Not live end-to-end verified:** successful Python/Pandas/NumPy execution, runtime isolation controls, artifact download, the browser execution journey, story completion POST, seeded content, and draft/finalize behavior against hosted Supabase.

## 1. Fully implemented and verified foundations

- FastAPI application and versioned router: `app/main.py`, `app/api/router.py`.
- Process health endpoint: `GET /api/v1/health`.
- Uniform safe JSON errors, request IDs, no-store responses, and content-type protection.
- Explicit-origin CORS validation; unsafe wildcard/path/credential configurations are rejected.
- Production API documentation control and fail-closed bearer authentication.
- Transactional PostgreSQL access with TLS, connection, statement, and lock timeouts.
- Ordered checksummed migration runner with target checks, advisory locking, drift detection, and verification.
- Private Storage buckets, RLS structure, protected answer keys, browser write restrictions, evidence immutability, and dataset path protection.
- Upload validation for Python, notebooks, CSV, and PDF with 10 MB limit, content checks, SHA-256, private paths, and cleanup attempt.

## 2. Implemented but not live end-to-end verified

| Method and endpoint | Actual behavior |
|---|---|
| `GET /api/v1/me` | Participant profile, durable intro marker, active team, members, server time |
| `POST /api/v1/me/intro-complete` | Idempotently records `profiles.intro_completed_at` and returns the marker |
| `GET /api/v1/teams/me` | Current active team |
| `GET /api/v1/rounds` | Three rounds with derived state, challenge counts, and team submission counts |
| `GET /api/v1/rounds/{round_id}` | Visible round and published challenges; locked rounds return 403 |
| `GET /api/v1/challenges` | Visible published challenges, optionally filtered by round |
| `GET /api/v1/challenges/{challenge_id}` | One released challenge; hidden content returns 404 |
| `GET /api/v1/datasets` | Released datasets without exposing Storage paths |
| `GET /api/v1/datasets/{id}/preview` | Bounded CSV preview after private server download |
| `POST /api/v1/datasets/{id}/download-url` | 60-second signed private URL |
| `GET /api/v1/submissions` | Team drafts and finalized versions with file metadata |
| `PUT /api/v1/submissions/{challenge_id}/draft` | Create/update draft with optimistic revision check |
| `POST /api/v1/submissions/{challenge_id}/files` | Validate/upload evidence and record metadata |
| `POST /api/v1/submissions/{challenge_id}/finalize` | Locked, versioned, idempotent finalization with audit record |
| `GET /api/v1/story-events` | Released events with participant read time |
| `POST /api/v1/story-events/{event_id}/read` | Idempotent read receipt |
| `POST /api/v1/executions` | Validates authority and queues Python with HTTP 202; never runs it in FastAPI |
| `GET /api/v1/executions` | Bounded team-owned execution history |
| `GET /api/v1/executions/readiness` | Worker heartbeat readiness separate from API liveness |
| `GET /api/v1/executions/{id}` | Team-owned authoritative execution status |
| `GET /api/v1/executions/{id}/result` | Immutable terminal output, exit metadata and artifact metadata |
| `POST /api/v1/executions/{id}/cancel` | Atomic queued cancellation or worker-coordinated running cancellation |
| `POST /api/v1/executions/{id}/artifacts/{artifact_id}/download-url` | Verifies team ownership and returns a short-lived private artifact URL |

These paths contain substantive database or Storage behavior; they do not return canned success responses. Local tests do not prove all of them against a real participant and hosted Storage.

## 3. Partially implemented features

### Authentication and authorization

The frontend uses Supabase password auth and the protected Next layout calls `getClaims()`. FastAPI independently verifies bearer tokens with Supabase Auth and resolves an active team. Repository queries enforce team and release filters.

Limits:

- `SUPABASE_JWKS_URL` is configured but unused; verification calls Supabase Auth for every request.
- No organizer or judge APIs exist.
- The privileged application database identity may bypass RLS, so repository filters remain security-critical.
- Hosted cross-team and suspended-account integration tests are absent.

### Submissions

Drafts, uploads, optimistic concurrency, immutable final versions, idempotency, locks, and audit records exist. Missing: evidence deletion/retrieval, submission detail/history API, evaluation job creation, judge review, score release, and participant feedback.

Storage and PostgreSQL are not one transaction. Failed metadata writes attempt object cleanup, but no orphan reconciler exists.

### Datasets

Visibility, list, preview, and signed download exist. Preview downloads and parses the entire CSV per request before returning a page; there is no server-side search, typed filtering, streaming, parquet path, or preview cache.

### Rounds, challenges, and story

Timing/release gates and generic challenge metadata exist. Completion is based on submissions. There is no prerequisite engine, scheduled transition service, automated story/clue release, or round-specific business logic. Story delivery polls rather than using realtime.

### Legacy introduction marker

The API and migration persist one optional marker on `profiles`, and the endpoint remains idempotent for compatibility. The current frontend no longer uses that marker to choose authentication, Welcome, or round-cinematic navigation. Supabase server claims protect routes; the post-sign-in Welcome is ephemeral, and each round cinematic is gated by the existing round-detail endpoint.

### Secure execution engine

The PostgreSQL queue, state machine, fencing tokens, leases, cancellation, independent worker, streamed dataset staging, bounded/sanitized output, private artifact storage/download, hardened Docker command, and safe sandbox-startup diagnostics are implemented. The fifth migration is deployed to hosted Supabase. Docker and the pinned image have been available in the normal user session, but the first authenticated queue-to-worker probe failed during sandbox startup; therefore actual isolated Python/Pandas/NumPy execution and runtime enforcement are still not demonstrated. This capability remains **implemented but operationally unverified**, not complete.

## 4. Mock or placeholder functionality

- `app/evaluation/README.md`: automated scoring and judge workflow are absent.
- `app/simulation/README.md`: deterministic Round 2/3 simulation is absent.
- Evaluation, reviews, decisions, simulation states, scores, clues, and releases remain schema scaffolding rather than implemented services.
- Development seed content is fixture data rather than a runtime mock API.

## 5. Missing backend modules

- Immutable dataset cache.
- Production sandbox deployment and real isolation verification, preferably with gVisor or a microVM boundary.
- Automated evaluation and result APIs.
- Judge assignment, review, feedback, and score release.
- Round 2/3 decisions and deterministic simulations.
- Leaderboard and released score endpoints.
- Organizer APIs for competition content and access control.
- Clue delivery APIs.
- Submission detail, evidence retrieval/deletion, and audit-history endpoints.
- Database/Auth/Storage readiness endpoints.
- Rate limiting, structured observability, background scheduling, realtime delivery, and orphan reconciliation.

## 6. Frontend/backend integration

Connected:

- Auth, profile/team, rounds, challenges, datasets, drafts, evidence, finalization, story events, and read receipts. The legacy introduction-completion endpoint remains available but is not part of the current journey.
- Canonical Round 1 now uses official challenge/dataset data and the real submission workbench.
- Round 2/3 routes respect official backend access and link released challenge dossiers.

Gaps:

- The Round 1 editor/console is connected to the execution API, including queueing, status polling, cancellation, history, results, and signed artifact downloads. Its browser-to-Docker journey is not yet operationally verified. Evaluation, score, leaderboard, judge, organizer, clues, simulation, and decision UI still have no corresponding working APIs.
- Round 2/3 deliberately show a boundary instead of accepting fake decisions.
- Dashboard cannot show simulated financial aggregates because no authoritative service exists.
- Fresh-profile versus returning-session behavior and the Welcome handoff still need a manual multi-browser journey check against hosted Supabase.

## 7. Database and Supabase status

Tracked migrations:

1. `20261022000100_initial_schema.sql`: competition entities, submissions, execution/evaluation/simulation/score scaffolding, stories, clues, and audit log.
2. `20261022000200_rls_and_storage.sql`: RLS, browser privilege restrictions, private buckets, and Storage read policies.
3. `20261022000300_phase3_competition.sql`: profiles, richer competition fields, drafts/files, story receipts, finalized timestamp, and MIME restrictions.
4. `20261024000100_participant_intro.sql`: nullable `profiles.intro_completed_at` marker.
5. `20261025000100_execution_engine.sql`: durable execution queue/results/artifacts, state guards, leases, team isolation, concurrency constraint, worker registry, and private artifact bucket.

All five migrations are recorded on the configured hosted project, with `5 applied, 0 pending`, and the schema verifier passes. This verifies schema deployment, not seeded content or object availability; there is still no complete hosted proof for every development seed and tracked CSV object.

## 8. Security and architecture findings

Positive controls include server-only secrets, safe error contracts, browser mutation revocation, private answer keys, private bucket paths, immutable evidence, idempotent finalization, locking, file validation, hashes, and short signed URLs.

Remaining risks include the privileged database role, no API rate limiting, Auth network dependency per request, full-object CSV preview parsing, best-effort Storage compensation, no metrics exporter, Docker default isolation until a stronger runtime is deployed, and no hosted isolation test suite.

## 9. Recommended priorities

1. Test fresh login → Welcome → dashboard, returning-session behavior, logout, and protected-route redirects in separate browser profiles against hosted Supabase.
2. Add hosted tests for active/suspended membership, release gates, cross-team denial, dataset access, draft conflicts, uploads, finalization, and receipts.
3. Introduce a least-privilege application database role.
4. Restart the API and worker with the current code, resolve the reported sandbox-startup diagnostic, and pass the authenticated A-L execution pipeline plus browser probe.
5. Deploy a dedicated Linux sandbox worker, build/promote the pinned image by digest, and prefer gVisor before a hostile public multi-team event.
6. Implement automated evaluation, then Round 2/3 decisions and deterministic simulation state.
7. Add judge, organizer, score/leaderboard, clues, and participant feedback APIs.
8. Replace whole-file CSV preview with a scalable strategy and add rate limits, metrics, and orphan reconciliation.
