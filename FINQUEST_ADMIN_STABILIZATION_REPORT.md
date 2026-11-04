# FinQuest Admin Stabilization Report

Date: 2026-11-05

## Final status

| Reported issue | Status |
|---|---|
| 1. Round control for all three rounds | IMPLEMENTED BUT NOT FULLY VERIFIED |
| 2. Admin/participant login routing | IMPLEMENTED BUT NOT FULLY VERIFIED |
| 3. Registered teams missing | IMPLEMENTED BUT NOT FULLY VERIFIED |
| 4. Team submissions missing | IMPLEMENTED BUT NOT FULLY VERIFIED |
| 5. Slow data fetching | IMPLEMENTED BUT NOT FULLY VERIFIED |
| 6. Admin navigation cleanup | FIXED AND VERIFIED |

The “not fully verified” classifications are deliberate: local tests, type checks, migration checks, and production build pass, but the fixes have not been exercised against an isolated hosted Supabase instance with real authenticated admin/team browser sessions. No production migration or content publication was performed.

## Issue resolution

### 1. Round control

**Symptom:** Round 1 was closed with disabled controls while later rounds exposed partial controls.

**Root cause:** the lifecycle treated `closed` as terminal in both the backend transition table and the frontend action map. Runtime controls and legacy `rounds.status/starts_at/ends_at` could also diverge.

**Fix:** added an explicit, authorized, revision-checked `unlock` transition from `closed` to `locked`. Reopening is intentionally two-step (`closed → locked → open`), preserving submissions and timer history. All mutations remain server-authoritative, audited, protected by RBAC, and guarded by optimistic revision checks. Legacy round availability fields are synchronized after each action. The UI exposes state-appropriate controls and requires a reason/confirmation for critical actions.

**Limitation:** the new `unlocked` timer event constraint migration must be applied to the target Supabase project before live use. Real refresh/participant-access behavior is not hosted-E2E verified.

### 2. Role-based authentication routing

**Symptom:** admins could land on `/welcome`; a participant following an admin session could land on `/admin`.

**Root cause:** post-login navigation trusted a client redirect target and stale flow state instead of resolving the new session’s role through the protected backend.

**Fix:** login now resolves `/api/v1/admin/me` after Supabase sign-in. A verified admin goes to `/admin`; an authenticated non-admin receiving the expected 403 follows the participant welcome flow. Existing sessions go through `/auth/resolve`. Logout clears role-specific welcome state and request identity changes prevent cross-user GET sharing. Participant bootstrap also detects an admin session and routes it away from participant pages.

**Limitation:** unit tests cover both role outcomes, and the production build succeeds; fresh-browser, two-browser, expiry, and browser-history scenarios still require live browser verification with real Supabase sessions.

### 3. Registered teams

**Symptom:** the Teams page was empty despite registered team credentials.

**Root cause:** the administrative projection referenced nonexistent `round3_game_sessions.status`, causing the entire request to fail. Its joins could also duplicate teams as related rows increased.

**Fix:** the list uses the actual `turn_status`, a lateral roster aggregate, bounded search/status pagination, correct registration/contact/login state, and set-based progress checks. Added team detail plus audited suspend/reactivate operations. Credential reset remains in the Teams workflow; plaintext passwords are never recovered. Permanent delete was deliberately not exposed because teams own immutable evidence.

**Limitation:** SQL shape and migration schema were verified locally, but a populated hosted team list and RLS/RBAC behavior remain to be tested manually.

### 4. Submission review

**Symptom:** Submissions displayed “Competition data is temporarily unavailable.”

**Root cause:** team lookup failure cascaded into the review UI, and repository projections used stale/nonexistent columns—especially in Round 2 borrowers and Round 3 sessions/ledger/chapters.

**Fix:** implemented a read-only team/round review projection:

- Round 1: submitted code/structured answer, status, version/timestamps, dataset metadata, attached-file metadata, and automated evaluation data.
- Round 2: immutable finalized contract plus borrower allocation lines using current schema names.
- Round 3: canonical financial state, immutable action receipts/ledger entries, and chapter results; no synthetic submission is created.

Judge access is constrained to assigned teams/rounds. Review does not execute code, replay actions, or mutate evidence.

**Limitation:** actual populated records from all three rounds were not queried on hosted Supabase.

### 5. Performance

**Symptom:** participant and admin data loads were slow even for small traffic.

**Root cause:** a three-request participant startup waterfall, duplicate concurrent GETs, invalid/repeated admin query work, missing administrative indexes, and a stale migration test harness.

**Fix:** introduced a single participant bootstrap endpoint, user/path-scoped in-flight GET deduplication, set-based/bounded team queries, SQL file aggregation, targeted indexes, and full migration discovery in the embedded DB harness. See `FINQUEST_PERFORMANCE_REPORT.md`.

**Limitation:** no safe isolated hosted environment was available for 1/10/30/40-team median/p95 testing. Capacity is not claimed.

### 6. Navigation

**Symptom:** the sidebar contained five pages requested for retirement and several remaining pages were placeholders.

**Fix:** the visible sidebar now contains exactly Overview, Teams, Round Control, Competition Timer, Submissions, Judging, Results, and Settings. Retired routes resolve safely as not found. Credential issuance/reset and audit logging remain available through supported workflows/backend services.

**Verification:** route allow-list, typecheck, unit tests, lint, and production build pass.

## Additional page repairs

- **Overview:** real active/inactive/team totals, round controls, completion counts, and recent Round 1 submissions.
- **Judging:** team/round selection, published rubric and assignment enforcement, decimal score validation against category maxima, revision conflicts, persisted draft/submitted evaluations, and audit entries. It does not alter participant evidence or gate progression.
- **Results:** authoritative team × round projection from persisted `scores`; absent values are shown as not scored rather than invented.
- **Settings:** a useful read-only summary of supported competition/authentication/schedule/round configuration. No fake editable settings or generic database editor was added.

## API changes

### Added

- `GET /api/v1/competition/bootstrap`
- `GET /api/v1/admin/teams/{team_id}`
- `POST /api/v1/admin/teams/{team_id}/status`
- `GET /api/v1/admin/judging?team_id={id}&round_id={id}`
- `PUT /api/v1/admin/judging/{assignment_id}`
- `GET /api/v1/admin/results`
- `GET /api/v1/admin/settings`

### Corrected/retained

- `GET /api/v1/admin/overview`
- `GET /api/v1/admin/teams` (search, status, limit, offset)
- `POST /api/v1/admin/rounds/{round_id}/control`
- `GET /api/v1/admin/teams/{team_id}/submissions`
- Existing team creation and credential reset endpoints

## Database change

New migration: `Finquest_backend/supabase/migrations/20261105000100_admin_stabilization.sql`.

It adds the audited `unlocked` event value and non-destructive indexes. Embedded PostgreSQL applied all 11 migrations successfully. The migration was **not** applied to hosted Supabase.

## Changed files

### Backend

- `Finquest_backend/app/api/v1/admin.py`
- `Finquest_backend/app/api/v1/competition.py`
- `Finquest_backend/app/repositories/admin.py`
- `Finquest_backend/app/schemas/admin.py`
- `Finquest_backend/supabase/migrations/20261105000100_admin_stabilization.sql`
- `Finquest_backend/tests/test_admin.py`
- `Finquest_backend/tests/test_migrations.py`

### Frontend

- `Finquest_Frontend/frontend/scripts/test-database.mjs`
- `Finquest_Frontend/frontend/src/app/(admin)/admin/[section]/page.tsx`
- `Finquest_Frontend/frontend/src/app/(admin)/admin/layout.tsx`
- `Finquest_Frontend/frontend/src/app/auth/resolve/page.tsx`
- `Finquest_Frontend/frontend/src/app/login/page.tsx`
- `Finquest_Frontend/frontend/src/features/admin/admin-console.tsx`
- `Finquest_Frontend/frontend/src/features/admin/admin-shell.tsx`
- `Finquest_Frontend/frontend/src/features/auth/login-form.tsx`
- `Finquest_Frontend/frontend/src/features/competition/competition-provider.tsx`
- `Finquest_Frontend/frontend/src/lib/api/admin.ts`
- `Finquest_Frontend/frontend/src/lib/api/client.ts`
- `Finquest_Frontend/frontend/src/styles/admin-stabilization.css`
- `Finquest_Frontend/frontend/tests/competition-provider.test.tsx`
- `Finquest_Frontend/frontend/tests/login.test.tsx`

### Reports

- `FINQUEST_ADMIN_STABILIZATION_REPORT.md`
- `FINQUEST_PERFORMANCE_REPORT.md`

No file under `visualize-frontend/` was modified.

## Test results

| Command/check | Result |
|---|---|
| `Finquest_backend/.venv/Scripts/python.exe -m pytest` | **112 passed, 5 skipped** |
| `npm run test:db` | **16 passed**; all migrations + RLS/security assertions in embedded PostgreSQL |
| Frontend Vitest, single worker | **33 passed in 9 files** |
| Frontend typecheck | **PASS** |
| ESLint on all files changed in this task | **PASS** |
| Full frontend lint | **FAIL: 3 pre-existing errors, 1 warning** in `execution-console.tsx` and `round-one-workspace.tsx` |
| Next.js production build | **PASS** |
| `git diff --check` | **PASS** (line-ending notices only) |

The five skipped backend tests are Docker/sandbox integration checks and are unrelated to the admin stabilization. Embedded PostgreSQL is real SQL execution but is not a substitute for hosted Supabase Auth/Storage/RLS E2E. All files changed by this task pass ESLint; the full lint command remains red because of three existing `react-hooks/set-state-in-effect` violations and one unused-variable warning in participant execution/Round 1 files outside this task's scope.

## Manual verification checklist

Run this only after applying the migration to an isolated/staging Supabase project and starting the current backend/frontend:

- [ ] Fresh profile: admin login lands at `/admin`; refresh stays admin.
- [ ] Admin logout, then shared team login: participant welcome/dashboard appears, never admin.
- [ ] Team logout, then admin login: admin appears with no participant flash.
- [ ] Team opening `/admin` is denied; admin opening participant welcome resolves to admin.
- [ ] Two browser profiles remain independently authenticated.
- [ ] Teams shows all registered teams exactly once; search/status/next page work.
- [ ] Suspend a fixture team, verify participant access is denied, reactivate it, and verify access returns; confirm audit entries.
- [ ] For each round, verify lock/open/pause/resume/extend/close; verify closed → unlock → open and state persistence after refresh.
- [ ] Confirm unauthorized participant/judge operations return 403 and stale revisions return 409.
- [ ] Review one fixture team with real Round 1 submission, Round 2 contract, and Round 3 finalized session; verify source evidence is unchanged.
- [ ] Save/reload a judge evaluation with a published rubric/assignment; verify invalid and stale scores fail.
- [ ] Confirm Results uses persisted scores and missing values say “Not scored.”
- [ ] Run isolated 1/10/30/40-team load tests and record median/p95/error rate.

## Security and integrity

- Admin roles are resolved by the backend, not localStorage.
- Privileged endpoints retain explicit permission checks.
- Team status changes and round/judging mutations are audited.
- Shared team credentials remain one login per team; plaintext recovery was not added.
- Team deletion is not exposed because evidence ownership makes blind deletion unsafe.
- Review paths are read-only and do not execute code or replay financial actions.
- GET deduplication is scoped by authenticated user ID and URL; sensitive responses are not shared across users.
- RLS is not disabled and financial calculations/business rules were not changed.

## Remaining blockers

1. Apply the new migration in a controlled environment.
2. Run real Supabase Auth/RLS/Storage E2E with admin and shared team fixtures.
3. Populate published judging rubrics/assignments before expecting manual scoring UI to save.
4. Complete isolated 30–40-team load testing and query-plan inspection.
5. Docker sandbox tests remain skipped unless Docker and the runtime image are available.

No commit, push, deployment, content publication, or hosted database mutation was performed.
