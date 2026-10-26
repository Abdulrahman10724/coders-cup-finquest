# FinQuest Phase 5A Verification Report

**Date:** 2026-10-26  
**Overall status:** **PARTIAL** — local implementation, calculations, API contracts, and isolated PostgreSQL behavior pass; hosted Supabase/Auth/Storage publication and authenticated HTTP end-to-end remain not verified.

## Feature verdicts

| Requirement | Verdict | Evidence |
|---|---|---|
| All three rounds load from centralized content | PASS | 12 manifest entries validate; rounds 1/2/3, questions, datasets, and scenarios resolve. |
| Schema, missing file and duplicate identity validation | PASS | Isolated-copy tests reject missing CSV, repeated identity, malformed references, and multiple published Round 2 scenarios. |
| Private content protection | PASS | Public/private payload test passes; private table read is denied by schema assertions. |
| Publishing dry-run and test-fixture protection | PASS | Every bundled fixture plans `validate-only`; publisher rejects a set with no explicitly published content. |
| Real Storage/database publication | NOT VERIFIED | No test content was published to hosted Supabase; no disposable Storage project was attached. |
| 400 G → 600 G dynamic configuration | PASS | Same calculation module passes both fixtures; API response-contract test changes version/treasury without route or calculation edits. |
| Valid/over-budget/negative/borrower limit/zero/unknown allocation | PASS | Decimal calculation tests cover configured budgets, reserve, limits, integer policy, malformed/negative values, zero and unknown borrowers. |
| Draft persistence and update | PASS | Isolated PostgreSQL persists separate team drafts; repository tests require revision on updates. |
| Revision conflict | PASS | Existing draft without/mismatched revision returns 409 by repository contract; overwrite bug fixed. |
| Team ownership | PASS | RLS exposes only own team draft/contract/baseline; repository queries also filter by team. |
| Final contract persistence | PASS | Isolated PostgreSQL stores contract, lines, audit row and baseline. |
| Immutability and duplicate prevention | PASS | Database triggers reject contract/baseline changes; unique scenario/idempotency constraints reject duplicates. |
| Idempotent replay | PASS | Repository replay returns the sealed contract before release revalidation; closed-round replay bug fixed. |
| Finalization rollback | PASS | Forced line foreign-key failure rolls back the entire contract transaction. |
| Round 3 financial snapshot | PASS | Versioned treasury, totals, reserve, ruleset and per-borrower exposures persist without judge evaluation. |
| Manual evaluation independence | PASS | Contract constraint keeps evaluation `pending`; baseline creation has no judge dependency. |
| Unauthenticated requests | PASS | Actual FastAPI TestClient receives 401 for Round 2 scenario. |
| Locked round | PASS | Repository returns 403 when no released/open scenario is visible; RLS release policy excludes locked rounds. |
| Hidden datasets and private answers | PASS | Existing isolated PostgreSQL security tests pass. |
| Unauthorized evidence references | PASS | Repository ownership test returns 422; duplicate references are schema-rejected. |
| Existing submissions/auth/release gates | PASS | Existing backend, frontend, and database regression suites pass. |
| Real Round 1 Docker regression in this run | NOT VERIFIED | Four conditional container tests skipped because this test process cannot access Docker. Earlier manual participant runs are not substituted for this verification run. |
| Hosted migrations and records | NOT VERIFIED | Migration 6 was not applied to hosted Supabase. |
| Authenticated participant HTTP end-to-end | NOT VERIFIED | Local API was not running and no disposable hosted Auth/Storage target was available. |

## Commands and actual results

```powershell
cd Finquest_backend
.venv\Scripts\python.exe -m scripts.content --dry-run
```

Result: `valid: true`; 12 versioned items; all temporary fixtures `validate-only`.

```powershell
.venv\Scripts\python.exe -m pytest -q
```

Result: **61 passed, 5 skipped, 1 warning**. The warning is the existing Starlette/httpx deprecation. Four skips are conditional real-container probes and one is the Windows symlink-policy probe.

```powershell
.venv\Scripts\python.exe -m compileall -q app scripts
```

Result: PASS.

```powershell
cd Finquest_Frontend\frontend
npm.cmd run test:db
```

Result: **15 database checks passed**. All six migrations applied to isolated embedded PostgreSQL. Phase 5A ownership, immutability, duplicate prevention, baseline creation and rollback checks passed.

```powershell
npm.cmd run typecheck
npm.cmd run test -- --run
npm.cmd run build
```

Results: typecheck PASS; **22 frontend tests passed**; production build PASS.

Final counted automated assertions/checks: **98 passed, 0 failed, 5 skipped** (61 backend + 22 frontend + 15 database). Content plan entries and build/typecheck are not added to that total.

## Bugs found and fixed

1. **Missing read RLS policies:** tables were non-writable but lacked defense-in-depth ownership/release read policies. Added published-content and own-team policies while retaining mutation revocation.
2. **Lost-update path:** an existing financial draft could be updated without `expected_revision`. Existing drafts now require it.
3. **Post-finalization edits:** a sealed contract did not prevent later draft writes. Updates now return 409.
4. **Idempotency after closure:** replay checked current round release before looking up the idempotency key. Existing successful retries now return the original contract even after closure.
5. **Ambiguous active scenario:** multiple Round 2 scenarios could be marked published in one authored set. Validation now rejects this.
6. **Duplicate evidence references:** repeated UUIDs were accepted. Schema validation now requires uniqueness.
7. **Stale Round 1 regression assertion:** frontend test expected automatic dataset selection after the performance change. Updated it to the explicit no-dataset default; rerun passed 22/22.

## Remaining limitations and risks

- The content publisher's real Supabase Storage staging, hash retry, database activation, and interruption recovery need a disposable hosted integration target.
- The full participant journey (real Supabase Auth → API → hosted PostgreSQL → draft → final contract → snapshot) is not claimed.
- Official questions, borrowers, treasury values, and Round 3 assumptions remain intentionally unfinished; all bundled authored examples are marked `test`.
- Migration 6 is local only. Applying it requires explicit target authorization and migration review.
- Conditional Docker probes did not execute in this environment, so Round 1 sandbox regression is not part of the PASS verdict.
- No test content or submissions were written to the hosted project, and no Git push was performed.

## Completion assessment

The Phase 5A **local backend foundation is verified** for configurable content, deterministic finance, persistence constraints, team isolation, immutable contracts, and Round 3 baseline creation. Phase 5A is not fully production-complete until migration 6 and the authenticated publish/finalize journey pass against a disposable real Supabase/Auth/Storage environment.
