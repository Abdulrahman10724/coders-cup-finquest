# Round 3 complete implementation report

This report covers the Round 3 crisis shell, Asset Liquidation, and Borrower Recovery as they exist in this repository after the shared-liquidity connection. It records what was already in place, what changed, and what was not verified against a live database.

## Architecture

Round 3 is one crisis session per team, stored in `round3_game_sessions` and `round3_financial_states`. Available liquidity is unrestricted cash plus any unallocated Round 2 reserve, minus cash already committed inside the crisis engine.

Two desks write that same cash balance:

- Asset Liquidation sells from the ten-asset catalogue and credits `net_selling_price`.
- Borrower Recovery credits only the immediate payment on an accepted agreement.

Future borrower instalments are stored as scheduled payments and as a memo ledger row (`borrower_recovery_commitment`). They are not added to unrestricted cash.

Both desks take the Postgres advisory lock `round3-liquidity:{team_id}` before changing that balance. Asset sale receipts and borrower recovery receipts are separate rows in `round3_financial_ledger_entries`, with entry types `asset_liquidation` and `borrower_recovery`.

The participant UI lives in `Finquest_Frontend/frontend/src/features/round-three/`. `LivingVaultGame` still owns the crisis route. The asset catalogue and borrower inbox read their own APIs. They no longer stage a second local cash figure into the crisis action plan.

## Backend changes

- `tests/test_migrations.py` now expects 15 migration files. Checksum drift detection is unchanged: an edited file still fails, and a gap in history still fails.
- Borrower agreement saves in `PostgresBorrowerStore` credit `agreement.immediate` onto `round3_financial_states.unrestricted_cash` in the same transaction as the agreement row.
- The credit uses a deterministic receipt key derived from the borrower session id. A second insert hits the existing receipt uniqueness rule and rolls back.
- A memo ledger row records the future instalment total with direction `memo`. The cash update does not include that total.
- If the team has no open, published Round 3 session, the agreement is rejected and nothing is stored.
- The in-memory borrower store credits the same session object the asset store updates when a test attaches `SessionCashBook`. Tests that do not attach a book keep the previous behaviour, because those tests never had a crisis balance.
- Borrower responses include `shared_liquidity` only when that balance exists.
- Asset sale behaviour, borrower dialogue, thresholds, and the 50 / 30 / 20 score weights were not rewritten.

## Frontend changes

- The asset desk loads `GET /round-3/assets`. All ten catalogue assets are shown from that response. The previous local eight-asset list, which omitted the ledger presses and the Knockturn warehouse and priced sales in the browser, is gone.
- Investigation calls `POST /round-3/assets/{id}/investigate`. Annual income, maintenance, obligations, and market notes stay hidden until that response returns the report.
- Sale preview calls `POST /round-3/assets/{id}/sale-preview` and does not call sell. Confirm sends only `idempotency_key`. The dialog shows the server quote. After a sale, the screen shows `liquidity_after` from the receipt.
- Completion calls `POST /round-3/assets/complete` and then shows the evaluation totals.
- Borrower correspondence still uses the negotiation API. An accepted agreement is no longer copied into the crisis action plan, which would have credited the same cash a second time on commit.
- The treasury dashboard reads `GET /round-3/liquidity`, the borrower inbox, and borrower scores. Track status is `not started`, `in progress`, or `completed` from those payloads. Collected cash and future instalments are shown separately.
- The final statement does not award a combined Round 3 grade. It says the evaluation is incomplete until every assigned borrower file is closed and asset liquidation is marked complete.

## API connections

| Desk | Routes |
|---|---|
| Crisis session | `/round-3/scenario`, `/round-3/sessions/{id}/initialize`, `/round-3/sessions/{id}/state` |
| Assets | `/round-3/assets`, `/round-3/assets/{id}`, `/investigate`, `/sale-preview`, `/sell`, `/round-3/assets/evaluation`, `/round-3/assets/complete`, `/round-3/liquidity` |
| Borrowers | `/round-3/borrowers`, `/scores`, `/conversations`, `/greeting`, `/choices`, `/questions`, `/proceed`, `/offers`, `/negotiation` |

Team id comes from the authenticated membership. Client prices, scores, and team ids are not accepted as authority. The asset sell schema still accepts a price field and discards it.

## Shared financial state

Asset sales already added net proceeds to `unrestricted_cash` and wrote an `asset_liquidation` credit. Borrower agreements now do the same for the immediate payment only.

Addition is commutative, so selling first and recovering first finish on the same cash total when the amounts are the same. A repeated asset sale is rejected. A repeated save of the same agreement does not credit again. A rejected offer writes no credit. Another team's session balance is left unchanged.

Outflow controls in the crisis shell can still stage `pay_obligation` and `draw_financing` on the older action plan. Those are not part of the two desk ledgers. A later crisis commit uses the session revision, so a stale plan is rejected rather than applied on top of an old balance.

## Scoring

Borrower scores remain financial recovery 50%, deal quality 30%, and negotiation effectiveness 20%. Collected cash in that score is the immediate payment. Committed recovery includes the agreed total. Future instalments are not collected cash.

Asset evaluation still records sale snapshots: cash raised, book loss, income sacrificed, maintenance saved, net contribution over the two-year horizon, and operational impact. The seeded catalogue sets `liquidity_target` to null. The evaluation payload already returns `scoring_status: pending_approval`.

No combined Round 3 weight, target, or pass/fail formula was added. The dashboard withholds a final grade until both tracks are closed, and even then it does not invent a single score.

## Database and migrations

`supabase/migrations` contains 15 SQL files, including the four Round 3 files dated 12 November 2026:

- `20261112000100_round3_asset_liquidation.sql`
- `20261112000200_round3_borrower_negotiation.sql`
- `20261112000300_round3_borrower_seed.sql`
- `20261112000400_round3_borrower_scoring.sql`

No migration was applied in this session. No Supabase SQL was run. The borrower cash credit uses tables that already exist (`round3_financial_states`, `round3_action_receipts`, `round3_financial_ledger_entries`). Applying the pending files still requires `python -m scripts.migrate --apply` against the configured database.

## Test results

Commands were run from `Finquest_backend` with `.venv` (Python 3.13) and from `Finquest_Frontend/frontend`.

| Suite | Result | What it actually touched |
|---|---|---|
| Full backend `pytest` | 154 passed, 5 skipped, 0 failed | In-memory services, fake connections, and SQL text. No Supabase connection. |
| Asset liquidation file | Included in the full run; previously 16 passed on its own | In-memory store |
| Borrower negotiation file | Included in the full run; previously 17 passed on its own | In-memory store |
| New `tests/test_shared_liquidity.py` | Passed inside the full run | In-memory shared cash book, plus a text check of the Postgres credit SQL |
| Frontend `tests/round-three.test.tsx` and `tests/borrower-negotiation.test.tsx` | 9 passed | Mocked API |
| Frontend `npm test` | 11 files, 43 passed | Mocked API and component tests. No browser and no API server. |
| Frontend `tsc --noEmit` and `npm run build` | Passed | Next.js 16 production build, including `/round-3` |

Skipped backend tests: one symlink test in `test_execution_io.py`, and four Docker sandbox tests in `test_sandbox_integration.py`. Docker is not on PATH in this environment.

The shared-liquidity cases that passed in memory:

1. Bullion sale then Rowan agreement, and the reverse order, both finish at 8,185 G from a 1,000 G opening (185 G sale + 7,000 G immediate).
2. The 24,000 G of future instalments is a memo, not part of that 8,185 G.
3. Saving the agreement again does not credit twice.
4. A rejected Rowan offer leaves cash at the opening balance.
5. A second sale of the same asset is rejected, and the other team's 1,000 G does not move.
6. An agreement with no crisis session is rejected before it is stored.

These are not live database tests.

## Remaining blockers

- Live Supabase is not confirmed. Migrations may be unapplied. A signed-in team was not exercised in a browser against the API.
- `scripts.migrate --apply` was not run.
- The four Docker sandbox tests and the Windows symlink test remain skipped.
- `liquidity_target` is null in the asset catalogue seed. A combined Round 3 score needs an approved formula before anyone should compute one.
- The crisis session must already be initialized before a borrower agreement can credit cash. The Round 3 page initializes it on load when the scenario is released. If the round is not released, the desks show the API error instead of a local catalogue.
