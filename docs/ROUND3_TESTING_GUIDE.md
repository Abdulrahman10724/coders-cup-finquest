# Round 3 testing guide

Run backend commands from `Finquest_backend`. The virtual environment is `.venv` on Python 3.13. Run frontend commands from `Finquest_Frontend/frontend`.

The asset, borrower, and shared-liquidity tests do not open Supabase. A passing pytest run is not proof that migrations have been applied or that a signed-in team can use the desks.

## Asset Liquidation

```powershell
cd C:\Users\F I ENTERPRISES\Desktop\coders-cup-finquest\Finquest_backend
.\.venv\Scripts\python.exe -m pytest -q tests/test_asset_liquidation.py --tb=line
```

This file uses `MemoryLiquidationStore`. It checks the ten-asset catalogue, investigation credits, sale preview, one-time cash credit, the three-sale cap, rollback, team isolation, completion, and rejection of a client-supplied price.

## Borrower Recovery

```powershell
cd C:\Users\F I ENTERPRISES\Desktop\coders-cup-finquest\Finquest_backend
.\.venv\Scripts\python.exe -m pytest -q tests/test_borrower_negotiation.py --tb=line
```

This file uses `MemoryStore`. It checks the six borrowers, greeting, dialogue, the three-question limit, offers, instalment dates, counteroffers, agreements, rejections, the 50 / 30 / 20 score, and team isolation. Future instalments stay out of `collected_cash`.

## Shared liquidity

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_shared_liquidity.py --tb=short
```

This file attaches the borrower store to the same in-memory cash session the asset store updates. It checks both orders, duplicate credits, a rejected offer, and a missing crisis session. It also reads the Postgres repository source to confirm the cash update adds the immediate payment and that future instalments are inserted as a memo. It does not connect to Postgres.

## Full backend suite

```powershell
.\.venv\Scripts\python.exe -m pytest -q --tb=line -ra
```

The latest run in this workspace was 154 passed, 5 skipped, 0 failed. The skips are `tests/test_execution_io.py` (symlinks are unavailable on this Windows account) and four tests in `tests/test_sandbox_integration.py` (Docker CLI is not installed or not on PATH).

Migration checksums are covered by `tests/test_migrations.py::test_real_files_and_checksum_drift`. It expects 15 files and still fails if a file's checksum changes.

## Frontend

```powershell
cd C:\Users\F I ENTERPRISES\Desktop\coders-cup-finquest\Finquest_Frontend\frontend
npm.cmd test
npm.cmd run typecheck
npm.cmd run build
```

Round 3 unit tests only:

```powershell
npx vitest run tests/round-three.test.tsx tests/borrower-negotiation.test.tsx
```

Those tests mock `assetLiquidationApi` and `borrowerNegotiationApi`. They do not call FastAPI.

## Run the application

Backend, from `Finquest_backend`:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Health: `http://127.0.0.1:8000/api/v1/health`.

Frontend, from `Finquest_Frontend/frontend`, after `.env.local` has the Supabase URL and publishable key:

```powershell
npm.cmd run dev
```

Open `http://localhost:3000`, sign in, and go to `/round-3`.

Apply migrations only through the repository runner, from `Finquest_backend`, with `DATABASE_URL` set in `.env.local`:

```powershell
.\.venv\Scripts\python.exe -m scripts.migrate --check
.\.venv\Scripts\python.exe -m scripts.migrate --apply
```

Do not paste the migration SQL into the Supabase SQL editor as a substitute.

## Participant journey

1. Sign in as a participant on an active team.
2. Open `/round-3`. The crisis page loads or initializes the Round 3 session. The dashboard liquidity figure comes from `GET /round-3/liquidity` once that session exists.
3. Open Borrower Recovery. The inbox lists only borrowers assigned to the team. Greet, choose dialogue, ask at most three financial questions, and submit one offer. The score separates collected cash from scheduled instalments.
4. Open Asset Liquidation. The catalogue lists the ten assets returned by the API. Investigate spends a credit. Preview does not change cash. Confirm sale credits the quoted net proceeds once and shows the balance from the receipt.
5. Return to the dashboard. Shared liquidity includes the asset proceeds and any immediate borrower payments. Future instalments stay listed as outstanding commitments.
6. Complete asset liquidation only after at least one sale. Close each borrower file by agreement or rejection. The final statement stays incomplete until both of those are true, and it does not publish a combined score.

If the round is not released, the desks show the API error. They do not fall back to a local asset price list.

## What is mocked, and what uses the database

| Check | Database |
|---|---|
| `test_asset_liquidation.py` | No. In-memory store and one overridden TestClient. |
| `test_borrower_negotiation.py` | No. In-memory store. |
| `test_shared_liquidity.py` | No. Shared in-memory balance, plus SQL text. |
| `test_migrations.py` | No. It reads the migration files and checks checksum logic. |
| Frontend Vitest | No. Module mocks. |
| `scripts.migrate --apply` | Yes. This was not run in the implementation session. |
| Signed-in browser journey | Yes, when the API and Supabase project are up. This was not executed here. |
