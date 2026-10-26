# Phase 6A Verification Report

Date: 2026-10-26  
Scope: local code, migration, content, unit/API contracts, and regression suite. No hosted Supabase mutation or content publication was performed.

## Verdict

**NOT READY FOR PHASE 6B.** The deterministic engine and local contracts are materially improved and all executable local tests pass, but the Phase 6A migration has not been executed against isolated PostgreSQL. Consequently transaction locking, concurrent team-member commits, rollback, relational constraints, RLS, persistence/reload, and authenticated Supabase end-to-end behavior remain **NOT VERIFIED**. Phase 6B should not build on an unexecuted persistence contract.

## Requirement matrix

| Requirement | Status | Evidence |
|---|---|---|
| Round 2 finalized contract to Round 3 state | PASS (logic) / NOT VERIFIED (DB) | `opening_state` reconciles treasury, allocation, reserve and exposures; repository selects a team-owned, internally consistent contract/baseline. Two allocation shapes tested. |
| Correct treasury, borrower exposure, available liquidity | PASS | Original treasury, unallocated reserve and exposure are separate; available liquidity excludes restricted and committed funds. |
| Exact calculations | PASS | `Decimal`, four-decimal half-up financing cost, Pydantic max four-decimal action amounts, PostgreSQL `numeric`. |
| Restricted/unrestricted separation | PASS | Restricted cash is never consumed by `_spend`; regression assertions cover separation. |
| Five Phase 6A actions | PASS | Withdrawal, recovery, asset sale, financing and security commitment have positive limits/invariants. |
| Preview without mutation | PASS (engine/API contract) / NOT VERIFIED (DB) | Deep-copy simulation test passes; preview repository contains no writes. |
| Atomic commit and immutable history | PASS (code/schema) / NOT VERIFIED (DB) | Transaction block, row lock, immutable receipt/ledger triggers, before/after snapshots and linked ledger. |
| Idempotency and duplicate protection | PASS (code/schema) / NOT VERIFIED (concurrency) | Team/key uniqueness; same request replays, changed request conflicts; post-lock recheck prevents same-key race. |
| Revision conflict 409 / validation 422 | PASS (code/API) | Explicit revision checks and `CrisisRuleError` mapping; strict bounded Pydantic input tests. |
| Session persistence/refresh/retry | PARTIAL | Schema and idempotent initialization exist; real database reload/retry was not runnable. |
| Auth/team isolation/RLS/release gates | PARTIAL | Supabase dependency, server-resolved team filters, open-round/deadline query, RLS policies and revoked direct scenario access inspected; live JWT/RLS tests not run. |
| Versioned content safeguards | PASS (local) | Validator/dry-run passes; one-published-scenario guard, immutable IDs/checksums and explicit test state. |
| No future event leakage | PASS (current fixture/API) | Endpoint returns only released current chapter/events; unreleased objectives rejected; direct authenticated scenario-table access revoked. |
| No premature chapter progression | PASS | No animation/client transition path exists; chapter remains server state. |
| History reconstruction | PASS (contract) / NOT VERIFIED (DB) | Ordered receipts include before/after states and ordered linked ledger entries. |
| Phase 6B architecture readiness | PARTIAL | Pending settlements, collateral ownership/encumbrance, collateral commitments and pending consequences are represented. Settlement maturation, collateral-allocation mechanics, authorized chapter transitions and cross-station consequence processing are not implemented (correctly deferred, but must be designed before 6B coding). |

## Bugs found and fixed

1. Asset sale with an omitted amount could raise `Decimal('None')` and return 500. Amount parsing now treats an absent sale amount correctly.
2. Emergency financing limit was per action, enabling repeated borrowing above the facility. It is now cumulative.
3. Reserve-floor validation did not subtract already committed liquidity. It now checks post-action available liquidity.
4. A finalized session could still preview/commit actions. Both paths now reject it.
5. Idempotency keys could replay a different scenario/action and the same-key race lacked a post-lock recheck. Request identity is now compared and rechecked after locking.
6. Scenario endpoint exposed all chapter definitions. It now returns only the released current chapter/events; unreleased objectives are invalid public content.
7. Direct authenticated select on crisis-scenario configuration could bypass API redaction. That grant was removed.
8. History omitted before/after snapshots and ledger records. History now returns reconstructable receipts with ledger entries.
9. Action commits lacked audit logs. A redacted audit event is now written transactionally.
10. Delayed asset sales recognized cash immediately. Authored delayed settlements now enter pending settlements without increasing cash.
11. Encumbered collateral could be sold unless the legacy `pledged` flag was set. `encumbered_by` is now also enforced.
12. Round 2 baseline values were accepted without reconciliation. Treasury, reserve, total allocation and exposure totals must now reconcile.
13. API monetary values in untyped state/ledger payloads could serialize inconsistently. State snapshots and ledger previews/history now expose exact strings.
14. Database relationships allowed a receipt/team or ledger/receipt session mismatch. Composite foreign keys and revision/amount checks were added.
15. The previous three suite failures used mutable repository content as immutable test fixtures. Tests now copy and normalize isolated fixtures; no published content was changed.

## Previous three failures

Reproduced failures:

- `test_all_three_rounds_and_references_validate`
- `test_test_fixtures_cannot_be_published`
- `test_all_nine_tools_and_private_document_source_validate`

Actual evidence showed Round 2 round/question/dataset/scenario/toolset files are currently `published`, while the tests asserted every source file was `test`. The publication-protection test therefore progressed to an attempted request to `example.supabase.co`. Resolution: build test-only copied content and set its states to `test`. This preserves active source content, keeps the publication guard meaningful, avoids network access, and does not weaken validation.

## Commands and results

```powershell
.\.venv\Scripts\python.exe -m scripts.content --dry-run
# valid: true; Round 3 crisis fixture: validate-only

.\.venv\Scripts\python.exe -m pytest -q
# 91 passed, 5 skipped, 0 failed (final local run)

.\.venv\Scripts\python.exe -m pytest -q -rs
# skipped: one Windows symlink test and four unrelated Docker sandbox tests
```

Docker/PostgreSQL probe: Docker named-pipe access was denied and `psql` was unavailable. The configured hosted Supabase database was deliberately not used because the task forbids production mutation. Therefore no real database tests are counted as passed.

## Security and integration limitations

- PostgreSQL migration execution/reproducibility: **NOT VERIFIED**.
- Actual row-lock concurrency with two team members: **NOT VERIFIED**.
- Forced mid-commit failure and database rollback: **NOT VERIFIED**.
- RLS using real Supabase participant JWTs and two teams: **NOT VERIFIED**.
- Hosted session initialization, refresh and retry: **NOT VERIFIED**.
- Locked-round behavior is covered by query inspection, not a real database test.
- No official Round 3 content is published; current content remains explicitly `test`.

## Gate to become ready

Apply migrations 6–8 to an isolated development PostgreSQL/Supabase project, publish only approved test content there, open Round 3 in that isolated environment, and run authenticated two-team tests for initialization, simultaneous commits, stale revisions, idempotent retries, forced rollback, RLS, locked round, wrong content version and history replay. Only after those pass should the verdict change to **READY FOR PHASE 6B**.
