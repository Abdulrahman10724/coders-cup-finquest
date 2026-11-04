# FinQuest Performance Report

Date: 2026-11-05

## Scope and evidence

This stabilization pass inspected the participant bootstrap, admin overview, team listing, submission review, authentication routing, database migrations, and client request behavior. It did not run destructive or high-volume traffic against the shared Supabase project.

The available environment supported source-level request/query analysis, the full Python test suite, an embedded PostgreSQL migration/RLS suite, frontend unit tests, type checking, linting, and a production Next.js build. It did not provide a safe isolated hosted Supabase instance populated with 1, 10, 30, and 40 concurrent teams. Consequently, hosted median/p95 latency and competition-day capacity remain **NOT VERIFIED**.

## Bottlenecks discovered

| Area | Before | Root cause | Change |
|---|---|---|---|
| Participant initial load | Three independent authenticated calls for profile, rounds, and story events | Each call repeated token verification, FastAPI dependency setup, and database connection work | Added `GET /api/v1/competition/bootstrap`; the provider now loads the three projections in one authenticated request |
| Duplicate client reads | Concurrent components could issue identical GET requests | No request coalescing in the shared API client | Added per-user, per-path in-flight GET deduplication; entries are removed when the request settles |
| Admin team list | Endpoint failed before useful data could render | Query referenced nonexistent `round3_game_sessions.status`; multi-table joins also risked duplicated rows | Replaced it with a set-based projection using `turn_status`, lateral roster aggregation, bounded pagination, and authoritative existence checks |
| Team progress projection | Repeated aggregate joins could inflate rows | Roster, submission, contract, and session relationships were joined into one expanding result | Uses correlated `exists`/`max` projections and one lateral roster aggregate |
| Submission review | Invalid Round 2 and Round 3 column assumptions caused failed requests | Repository query had drifted from migrations | Queries now use current borrower, financial state, receipt, ledger, and chapter columns; Round 1 files are aggregated in SQL |
| Database indexes | Common administrative filters lacked targeted indexes | Admin queries filter by status/team/finalization/assignment | Added a reviewable migration with indexes for team status, submission lookup, finalized contracts, Round 3 sessions, and judge assignments |
| Database test harness | New migrations were silently omitted | Migration filenames were hard-coded only through Phase 5B | Harness now discovers and applies every `.sql` migration in sorted order |

## Measurements

### Request and query-count measurements

These are deterministic code-path measurements, not network latency estimates:

- Participant bootstrap: **3 HTTP requests → 1 HTTP request**.
- Simultaneous identical GETs in one browser/user context: **N requests → 1 in-flight request**, with all callers sharing the same promise.
- Admin team list: one bounded SQL statement for up to 50 teams; no per-team follow-up query.
- Round 1 attached-file review: one aggregate subquery per selected submission projection, not a frontend request per file.

### Verification timings

| Check | Result | Observed time |
|---|---:|---:|
| Full backend suite | 112 passed, 5 skipped | 7.46 s on final run |
| Embedded PostgreSQL migration/RLS suite | 16 passed | 9.29 s |
| Frontend unit suite (single worker) | 33 passed | 67.38 s on final run |
| Next.js production compilation | Passed | 11.1 s compilation; 18.7 s type phase; 2.9 s page generation on final run |
| Frontend typecheck | Passed | Completed locally |
| Changed-file lint | Passed | Full lint still reports three pre-existing participant UI effect violations and one warning |

No valid pre-change hosted latency capture was available. The reported “temporarily unavailable” admin state was a correctness failure rather than a meaningful latency baseline, so no fabricated before/after milliseconds are presented.

## Database changes

`Finquest_backend/supabase/migrations/20261105000100_admin_stabilization.sql` adds only indexes and expands the round timer-event constraint to support the audited `unlocked` event. It was validated in embedded PostgreSQL but was **not applied to hosted Supabase**.

## Load-testing scope

No 10/30/40-team hosted load test was run because the supplied Supabase project is shared and the task prohibits modifying production/shared competition data. Capacity for 40 teams is therefore **NOT VERIFIED**.

A safe competition-day test should use an isolated Supabase project or disposable PostgreSQL clone and measure:

1. Login and `/competition/bootstrap` at 1, 10, 30, and 40 concurrent team sessions.
2. Dataset metadata/download signing and Round 1 execution queue submission.
3. Round 2 draft/finalization conflicts.
4. Round 3 preview/commit concurrency.
5. Admin overview, paginated teams, round controls, and submission review during participant traffic.
6. Median, p95, error rate, database connections, slow queries, lock waits, and frontend time-to-useful-content.

Suggested initial targets for the isolated test—not claims of current performance—are p95 under 1 second for read-only metadata/admin reads, p95 under 2 seconds for ordinary transactional writes excluding sandbox execution, and zero cross-team/cache leakage.

## Remaining risks and recommendations

- Apply and verify the new migration in a controlled environment before relying on round unlocking or the new indexes.
- Capture `EXPLAIN (ANALYZE, BUFFERS)` for team listing, overview, and all three submission projections against representative data.
- Configure and observe the existing database pool under 40 concurrent sessions; connection establishment may still dominate hosted latency.
- Add server-side timing/trace IDs and Supabase slow-query monitoring before competition day.
- Add abort signals for stale navigation requests; in-flight deduplication prevents duplicates but does not currently cancel a request after every caller leaves.
- Run browser measurements in a production build; React development mode is not a valid performance baseline.

## Verdict

The identified request waterfalls, duplicate reads, invalid admin queries, and missing administrative indexes were addressed. Local correctness and migration checks pass. Competition-day 30–40-team performance remains **IMPLEMENTED BUT NOT FULLY VERIFIED** until isolated hosted load testing is completed.
