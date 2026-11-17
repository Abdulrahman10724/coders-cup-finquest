# FinQuest Round 2 Final Reliability Report

## Outcome

Round 2 reliability improvements are implemented without changing the official `round2-80-20-v1` scoring formula. The work adds deterministic financial tie-breakers, admin-only missing-score reconciliation, and fixes the three previously failing backend test contracts.

No frontend, borrower data, private compliance truth, financial calculation, scoring weight, treasury limit, round progression, or database schema was changed.

## Files changed

| File | Purpose |
|---|---|
| `Finquest_backend/app/services/round2_ranking.py` | Exact-Decimal Round 2 ordering and competition-rank assignment. |
| `Finquest_backend/app/repositories/admin.py` | Adds authoritative Round 2 tie-breaker data to the leaderboard and implements score reconciliation. |
| `Finquest_backend/app/api/v1/admin.py` | Adds the authenticated admin reconciliation endpoint. |
| `Finquest_backend/app/schemas/admin.py` | Adds reconciliation input and Round 2 ranking output fields; fixes strict team login-ID validation. |
| `Finquest_backend/app/core/security.py` | Separates invalid credentials (401) from retryable upstream authentication failure (503). |
| `Finquest_backend/tests/test_round2_reliability.py` | Covers ranking, recovery, safety, idempotency, publication, version, and authorization behavior. |
| `Finquest_backend/tests/test_admin.py` | Verifies strict login ID behavior and unauthenticated reconciliation denial. |
| `Finquest_backend/tests/test_foundation.py` | Uses a structurally valid test JWT to exercise real upstream auth exception translation. |
| `Finquest_backend/tests/test_migrations.py` | Recognizes the legitimate nineteenth migration without deleting or renaming it. |

The previously implemented scoring and score-persistence files remain part of the current uncommitted work and are reused unchanged in formula: `app/services/evaluator.py`, `app/repositories/finance.py`, and their scoring tests/report.

## Round 2 leaderboard tie-breakers

For contracts carrying `round2-80-20-v1` and complete authoritative portfolio metadata, the independent `round_2_rank` uses:

1. Higher official Round 2 score.
2. Higher authoritative `total_expected_net_profit`.
3. Lower authoritative `total_ecl`.
4. Higher authoritative `remaining_treasury`.
5. Stable team UUID ordering for display only.

The implementation uses `Decimal` values from the finalized portfolio evaluation. Participant-entered calculations and private compliance truth are not used or returned.

The existing combined competition leaderboard keeps total competition score as its primary order. When its existing Round 2 comparison is reached, the same Round 2 tie-breaker ordering is used. A separate `round_2_rank` makes the official Round 2 placement explicit.

### Equal competitive rank

If score, profit, ECL, and remaining treasury are all equal, teams receive the same competition rank. Team UUID only stabilizes display ordering. Competition ranking uses the conventional sequence such as `1, 2, 2, 4`.

Legacy or incomplete records are not mixed into the current-version competitive ranking:

- `incompatible_scoring_version`: different stored scoring ruleset.
- `incomplete_tie_breaker_data`: missing exact authoritative ranking values.

Those rows remain visible and deterministically ordered, but `round_2_rank` is `null` rather than implying a meaningful comparison.

## Missing-score detection and recovery

Admin endpoint:

```text
POST /api/v1/admin/round2-score-reconciliation
```

Request body:

```json
{"apply": false}
```

The operation requires the existing `results.write` permission. In the current permission matrix this limits repair to `super_admin`. A participant, unauthenticated caller, organizer, judge, or support account cannot run it.

The repository checks the latest finalized Round 2 contract per team/round and detects:

- Missing `public.scores` row/value.
- Missing or placeholder `public.competition_round_scores` row.
- Missing/incompatible scoring version.
- Incomplete score-breakdown metadata.
- Stored breakdown version mismatch.
- Existing score value inconsistent with the stored authoritative evaluation.
- Missing competition score table.
- Already published results.

No organizer truth or restricted-borrower identity is returned.

### Dry-run

Use `apply: false` first. It performs no score or audit writes and reports records as `complete`, `would_recover`, or `manual_review`.

Example PowerShell call after obtaining a valid super-admin access token through the normal login flow:

```powershell
$headers = @{ Authorization = "Bearer $env:FINQUEST_ADMIN_ACCESS_TOKEN" }
$body = @{ apply = $false } | ConvertTo-Json
Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8000/api/v1/admin/round2-score-reconciliation" `
  -Headers $headers -ContentType "application/json" -Body $body
```

### Apply recovery

After reviewing the dry-run:

```powershell
$body = @{ apply = $true } | ConvertTo-Json
Invoke-RestMethod -Method Post `
  -Uri "http://127.0.0.1:8000/api/v1/admin/round2-score-reconciliation" `
  -Headers $headers -ContentType "application/json" -Body $body
```

Recovery only runs when:

- Stored scoring version is exactly `round2-80-20-v1`.
- Complete authoritative breakdown/final score exists.
- Recomputing through the unchanged current evaluator matches that stored final score.
- The target score row is missing.
- Results have not already been published.

It calls the existing idempotent persistence path and writes only missing targets. An existing score is never overwritten by reconciliation. Repeating the operation produces no duplicate rows or additional score writes. Apply actions are audited.

Incompatible historical records, inconsistent existing values, incomplete metadata, or published-result gaps are returned for manual review rather than recalculated or overwritten.

## Resolution of the three backend failures

### A. Team registration validation — fixed

Root cause: `TeamCreate.clean_login_id` converted invalid characters and spaces into underscores. This contradicted the test and made the submitted credential differ silently from user input.

Resolution: login IDs are normalized only to lowercase/trimmed form and then validated against the database-compatible pattern `^[a-z0-9][a-z0-9_-]{1,49}$`. Invalid spaces/symbols now raise validation errors. The existing underscore/hyphen migration remains supported.

### B. Retryable authentication failure — fixed

Root causes:

1. Retryable upstream errors were allowed to fall through to the final generic 401 when database fallback did not authenticate the user.
2. The test used malformed text (`test-token`), so structural JWT rejection correctly occurred before the mocked upstream client was called.

Resolution: retryable/non-auth upstream failures are tracked, database fallback is still attempted, and failure after that fallback returns sanitized HTTP 503. Definitive invalid credential/JWT errors remain HTTP 401. The test now uses a valid-shaped short-lived test JWT, so it exercises the intended remote exception path without bypassing signature verification.

### C. Migration count — fixed

The nineteenth file, `20261115000200_allow_underscores_team_login_id.sql`, is a legitimate tracked migration that updates the database login-ID constraint. It was not deleted or renamed. The brittle test now requires at least the established migration baseline and explicitly verifies this migration's version/name, while retaining all checksum/order drift tests.

No migration was applied to any database during this task.

## Test evidence

### Focused reliability and prior failures

```text
python -m pytest tests/test_round2_reliability.py tests/test_round2_scoring.py \
  tests/test_finance_repository.py \
  tests/test_admin.py::test_team_registration_requires_one_captain_and_safe_login_id \
  tests/test_foundation.py::test_authentication_distinguishes_invalid_sessions_from_upstream_failures \
  tests/test_migrations.py::test_real_files_and_checksum_drift \
  -q --basetemp .pytest-tmp-round2-reliability-focused2 -p no:cacheprovider
```

Result: **45 passed, 0 failed**.

### Affected Round 2/admin/auth/migration/Round 3 regression

Included Round 2 financial/compliance/scoring/finalization/repository tests, admin and auth tests, migration tests, and Round 3 API/handoff/unified-scoring tests.

Result: **129 passed, 0 failed**.

### Complete backend suite

Final result: **264 passed, 5 skipped, 0 failed**.

Only the existing Starlette `TestClient` deprecation warning remains.

## Limitations and operational notes

- The reconciliation endpoint was verified with isolated repository/API tests, not applied against hosted Supabase. No production or development score rows were modified.
- Legacy records without the official stored scoring version and complete breakdown require manual review by design.
- Published results block automatic recovery to prevent silent public-result changes.
- The branch reports two remote commits behind `origin/main`; no pull/rebase was performed because the working tree contains the requested uncommitted scoring work.
- No commit or push was performed.

## Scoring formula confirmation

The evaluator formula remains unchanged:

```text
Financial Return: maximum 80 (40 G fixed target)
Compliance Classification: maximum 20
Restricted Funding: -10 per funded prohibited borrower
Treasury Discipline: 0
Speed Bonus: 0
Final Score: clamp to 0–100
```
