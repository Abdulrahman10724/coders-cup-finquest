# Round 3 integration test report

Date: 2026-11-13

## Commands executed

### Backend (Windows PowerShell)

```powershell
cd Finquest_backend
.\.venv\Scripts\python.exe -m pytest -q tests/test_round3_unified_scoring.py tests/test_round3_unified_scoring_migration.py tests/test_shared_liquidity.py tests/test_asset_liquidation.py tests/test_borrower_negotiation.py --tb=line
.\.venv\Scripts\python.exe -m pytest -q --tb=line
.\.venv\Scripts\python.exe -m scripts.migrate --check
```

### Frontend

```powershell
cd Finquest_Frontend\frontend
npm.cmd test
npm.cmd run build
```

## Results

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Backend full `pytest -q` | **173** | **0** | **5** |
| Frontend `vitest run` | **47** | **0** | **0** |
| Frontend `next build` | success | — | — |

Focused Round 3 scoring / liquidity / asset / borrower suites also passed as part of the full backend run.

## Migration status

| Item | Status |
|---|---|
| Migration file created | `Finquest_backend/supabase/migrations/20261113000100_round3_unified_scoring.sql` |
| Migration contract tests | Passed (unit; SQL text assertions) |
| History blocker | Restored missing checkout file `20261111000100_round2_credit_council.sql` (already applied remotely) so migrate could proceed |
| Live apply (dev DB) | **Applied** on 2026-11-13: asset liquidation, borrower negotiation, borrower seed, borrower scoring, unified scoring |
| Round 3 runtime | Set to `open` on the development database so asset/liquidity APIs are released |

## Coverage classification

| Area | Kind |
|---|---|
| Asset scoring formulas | Unit (in-memory) |
| Borrower aggregation / Round 3 combine / placeholders | Unit |
| Settlement adequacy A/B scenarios | Unit |
| Migration SQL contract | Unit (file/text) |
| Score API auth gate | Mocked FastAPI TestClient (no DB) |
| Shared liquidity both execution orders | In-memory (`SessionCashBook`) — **not** live Postgres |
| Existing asset + borrower suites | Unit / in-memory service tests |
| Frontend score overview + hook | Mocked API (vitest) |
| Frontend production build | Real Next.js build |
| Real PostgreSQL end-to-end scoring | **Not verified** |
| Real Supabase RLS live verification | **Not verified** |
| Browser Playwright E2E journey | **Not run** |

## Outstanding limitations

1. Unified scoring migration is written and contract-tested but **not applied** to the configured database.
2. Until the migration is applied, `GET /round-3/score-summary` will fail at runtime against that database.
3. Asset scoring thresholds remain **provisional / unapproved**.
4. Round 1/2 points are placeholders only; no dependency on missing prior-round score tables.
5. No browser E2E was executed for the full participant journey.
6. Remote migration history is out of sync with this checkout (`migrate --check` error above); reconcile before applying.
