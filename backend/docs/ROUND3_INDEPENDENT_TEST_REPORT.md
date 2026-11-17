# Round 3 independent test report

Asset Liquidation and Borrower Recovery were executed separately, then the full backend suite was run. No Supabase SQL was executed, no migration was applied, and the two sub-rounds were not connected.

The Python environment was `Finquest_backend\.venv` (Python 3.13, packages from `requirements-lock.txt`). Working directory for every command: `C:\Users\F I ENTERPRISES\Desktop\coders-cup-finquest\Finquest_backend`.

## 1. Commands executed

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_asset_liquidation.py --tb=line
.\.venv\Scripts\python.exe -m pytest -q tests/test_borrower_negotiation.py --tb=line
.\.venv\Scripts\python.exe -m pytest -q --tb=line -ra
```

A combined run of the two files was also executed while the new tests were being checked:

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_asset_liquidation.py tests/test_borrower_negotiation.py --tb=short
```

That combined run ended `33 passed` after the instalment-date test was corrected to the real second-proceed response.

## 2. Tests discovered and executed

### Asset Liquidation

Discovered file: `tests/test_asset_liquidation.py`.

Support module, not a test file: `tests/asset_liquidation_memory.py`.

These other Round 3 files belong to the living-vault crisis engine, not the asset-liquidation desk. They were left out of the asset run and included only in the full suite:

- `tests/test_round3_engine.py`
- `tests/test_round3_api.py`
- `tests/test_round3_migration_contract.py`
- `tests/test_living_vault.py`
- `tests/test_living_vault_solver.py`

### Borrower Recovery

Discovered file: `tests/test_borrower_negotiation.py`.

No second borrower test module exists. There is no live-database borrower test.

## 3. Counts

| Run | Passed | Failed | Skipped |
|---|---:|---:|---:|
| `tests/test_asset_liquidation.py` | 16 | 0 | 0 |
| `tests/test_borrower_negotiation.py` | 17 | 0 | 0 |
| Full `tests/` suite | 148 | 1 | 5 |

Asset run: `16 passed, 1 warning in 3.25s`.

Borrower run: `17 passed in 1.14s`.

Full suite: `1 failed, 148 passed, 5 skipped, 1 warning in 15.37s`.

The warning on the asset run and the full suite is `StarletteDeprecationWarning` from FastAPI's `TestClient` import. It is not a test failure.

Skipped tests, all outside these two sub-rounds:

- `tests/test_execution_io.py`: symlinks are unavailable on this Windows account.
- `tests/test_sandbox_integration.py` (4 tests): Docker CLI is not installed or is not on PATH.

## 4. What each category verifies

### Asset Liquidation (`tests/test_asset_liquidation.py`)

| Test | What it checks |
|---|---|
| `test_catalog_is_ten_consistent_assets_and_indicators_follow_thresholds` | Ten fixed assets and public indicator rules. |
| `test_loss_and_negative_contribution_formulas_keep_their_sign` | Book-value loss and negative contribution keep their sign. |
| `test_marketplace_hides_investigation_fields_and_shows_derived_cards` | Marketplace cards omit hidden investigation fields. |
| `test_investigation_consumes_one_credit_reopens_free_and_rejects_the_sixth` | First investigation spends one of five credits. Reopening the same asset is free. A sixth new asset is rejected. Liquidity does not change. |
| `test_teams_keep_separate_credits_sales_and_liquidity` | Team A exhausting credits or selling an asset does not change Team B. |
| `test_preview_is_read_only_and_sale_credits_existing_liquidity_once` | Preview does not write state. Sale credits net proceeds once onto existing liquidity. The same idempotency key replays without a second credit. A second key on a sold asset is rejected. Reusing a key for a different asset returns 409. |
| `test_unknown_asset_and_repeat_preview_of_a_sold_asset_do_not_move_cash` | Unknown investigate, preview, and sale return 404 and write no ledger row. Preview of an already sold asset returns 422 and leaves cash unchanged. |
| `test_uninvestigated_asset_can_be_sold_and_the_fourth_sale_is_rejected` | Investigation is not required to sell. The fourth sale is rejected. Cash stays at the three-sale total. |
| `test_failed_credit_rolls_back_sale_status_and_liquidity` | A failed ledger credit rolls the sale and cash back. A later sale can succeed. |
| `test_concurrent_requests_cannot_create_duplicate_sales_or_credits` | Eight distinct keys produce one sale. Eight shared keys produce one credit. |
| `test_evaluation_uses_sale_snapshots_and_ignores_investigation_choices` | Score inputs come from the sale snapshot. Later catalog edits do not rewrite them. Investigation choice does not change the sale metrics. |
| `test_completion_requires_one_sale_then_freezes_the_team` | Completion before any sale is rejected. After one sale, completion freezes further sales and investigations. Repeating completion is an idempotent replay. |
| `test_closed_subround_finalized_session_inactive_asset_and_missing_round_are_rejected` | Closed sub-round, finalized session, inactive asset, unreleased round, and missing session are rejected. |
| `test_migration_seed_matches_catalog_and_database_guards_exist` | The asset SQL file matches the catalog and contains uniqueness, RLS, and immutability text. This reads the file. It does not apply it. |
| `test_postgres_store_resolves_only_the_authenticated_team` | Team id comes from the authenticated user lookup. A missing membership returns 403. The connection is a fake. |
| `test_asset_liquidation_routes_reject_anonymous_callers_and_client_prices` | Anonymous calls return 401. A client `team_id` is rejected. A client price does not replace the catalog net proceeds of 185 G. |

### Borrower Recovery (`tests/test_borrower_negotiation.py`)

| Test | What it checks |
|---|---|
| `test_catalog_has_six_fixed_profiles_and_the_same_facts_for_every_reader` | Elara, Rowan, Mira, Cassian, Lyra, and Dorian are fixed. Rowan's inflow answer is 40,000 G in three weeks. |
| `test_effects_are_bounded_and_identical_inputs_stay_identical` | Trust, resistance, disclosure, and willingness stay inside 0–100. The same offer decision repeats. |
| `test_greeting_starts_the_scripted_exchange_and_cannot_be_repeated` | Greeting opens the script. A second greeting returns 409. |
| `test_valid_choice_advances_and_updates_hidden_state_invalid_choice_does_not` | A valid choice moves the scene and updates hidden state. An unknown choice returns 422. Repeating the choice returns 409. |
| `test_investigation_allows_zero_through_three_questions_and_hides_the_rest` | Zero questions can proceed. One, two, and three questions work. The fourth is rejected. A repeated question is rejected. Elara's answer is not present in Rowan's transcript. |
| `test_formal_offer_is_single_coherent_and_separates_future_payments` | An offer before proceed is rejected. Investigation closes after proceed. Immediate cash above the borrower's cash is rejected. A total that does not equal immediate plus instalments is rejected. A negative total is rejected. A counteroffer stores no scheduled payments yet. A second offer returns 409. |
| `test_original_offer_can_be_accepted_or_rejected_without_a_counteroffer` | Rowan can accept, reach a neutral ending, or be rejected with no agreement. Collected cash on rejection is 0. An unaffordable high total is rejected. A neutral ending can score higher recovery than a positive one. |
| `test_two_negotiation_opportunities_then_the_third_is_rejected_and_the_session_stays_closed` | Two negotiation turns can reach an agreement. A third response and a new greeting return 409. The same history scores 89.5500 again. |
| `test_accepting_the_counteroffer_closes_immediately_and_a_rejection_stays_closed` | Accepting the counteroffer closes on turn 1. Walking away on turn 2 closes as rejected. |
| `test_personality_changes_the_result_for_the_same_money` | Lyra accepts the same money only after the evidence path. Dorian accepts the escrow offer only after the asset question. |
| `test_teams_cannot_see_or_act_on_each_others_borrowers` | Team B cannot greet Team A's borrower. Team A cannot greet a borrower assigned only to Team B. |
| `test_clients_cannot_submit_hidden_state_or_a_score` | `OfferSubmit` rejects `trust` and `final_score`. Default weights sum to 1.00. |
| `test_custom_weights_and_round2_override_are_explicit_and_team_specific` | A stored weight row changes only the weighted total. A Round 2 import changes one team's outstanding balance. `UnavailableRound2Source.funded_loans()` raises `Round2NotAvailable`. |
| `test_full_rowan_scenario_matches_the_score_formula` | Inbox, greeting, one choice, two questions, offer, counteroffer, both negotiation turns, outcome, and team score. Collected cash is 7,000 G. Committed recovery is 30,000 G. Final score is 89.5500. |
| `test_each_borrower_can_settle_and_future_instalments_stay_out_of_collected_cash` | All six borrowers reach an agreement. Zero questions are asked. Collected cash equals the immediate payment. Committed recovery equals the total. Scheduled instalments equal the difference. Recovery uses collected cash against that borrower's benchmark. The score text says skipping investigation is not an automatic penalty. |
| `test_instalment_dates_limits_and_a_repeated_proceed_are_rejected` | Offers above the outstanding balance, an immediate payment larger than the total, a first date on 12 November 2026, a last instalment past 90 days, and more than twelve instalments are rejected. A second proceed returns 422 and leaves the session in `offer_stage` with investigation closed. An unknown question id returns 422. |
| `test_migrations_match_the_catalog_and_lock_the_rules` | Borrower SQL text contains the session uniqueness rule, the three-question check, the two-turn check, RLS, and the weight row 0.50 / 0.30 / 0.20. This reads files. It does not apply them. |

The six agreement cases and the recovery they produced:

| Borrower | Agreed total | Immediate collected | Future instalments | Recovery |
|---|---:|---:|---|---:|
| Elara Vance | 36,000 G | 14,000 G | 11,000 G × 2 | 100.0000 |
| Rowan Thorne | 31,000 G | 7,000 G | 12,000 G × 2 | 87.5000 |
| Mira Selwyn | 36,000 G | 20,000 G | 8,000 G × 2 | 100.0000 |
| Cassian Vane | 50,000 G | 28,000 G | 11,000 G × 2 | 93.3333 |
| Lyra Pendelton | 40,000 G | 36,000 G | 4,000 G × 1 | 90.0000 |
| Dorian Blackwood | 31,000 G | 15,000 G | 16,000 G × 1 | 50.0000 |

Lyra's case uses the two evidence dialogue choices so her willingness gate opens. She still asks zero financial questions. Dorian's case is path A and does not ask the asset question. His future 16,000 G is committed recovery only.

## 5. Unit tests versus live database or API

Both sub-round files are in-memory and file-contract tests.

- Borrower sessions use `MemoryDatabase` and `MemoryStore`.
- Asset sessions use `MemoryLiquidationDatabase` and `MemoryLiquidationStore`.
- The asset route test uses FastAPI `TestClient` with `get_current_user` and `get_liquidation_service` overridden. It does not start uvicorn and does not open Postgres.
- `test_postgres_store_resolves_only_the_authenticated_team` uses an in-test fake connection.
- Migration tests compare SQL text with the catalog. They do not call `scripts.migrate --apply`.

Nothing in these two files, and nothing in the full run that passed, connected to Supabase. `DATABASE_URL` was not required. Round 2 loan tables were not read. The only Round 2 check is that `UnavailableRound2Source.funded_loans()` raises `Round2NotAvailable`.

There is no automated live-database or live-HTTP coverage for either sub-round in this repository. A passing result here does not show that the SQL migrations have been applied or that a signed-in team can load the desks.

## 6. Failures

### Full suite: `tests/test_migrations.py::test_real_files_and_checksum_drift`

```text
assert 15 == 12
```

`load_migrations()` found 15 SQL files. The test still expects 12.

`supabase/migrations` contains 11 files dated before 12 November 2026, plus:

- `20261112000100_round3_asset_liquidation.sql`
- `20261112000200_round3_borrower_negotiation.sql`
- `20261112000300_round3_borrower_seed.sql`
- `20261112000400_round3_borrower_scoring.sql`

The assertion was updated for the asset-liquidation file and was not updated for the three borrower files. That is why the count is 15 rather than 12. The tests added in this session do not change that count. Asset Liquidation and Borrower Recovery both passed on their own.

Suggested fix: change `assert len(migrations) == 12` in `tests/test_migrations.py` to `assert len(migrations) == 15`. Do not delete the borrower SQL files to satisfy the old number. This report does not make that edit.

No asset or borrower test failed in the final runs.

## 7. Tests added in this run

In `tests/test_asset_liquidation.py`:

- `test_unknown_asset_and_repeat_preview_of_a_sold_asset_do_not_move_cash`

In `tests/test_borrower_negotiation.py`:

- `test_each_borrower_can_settle_and_future_instalments_stay_out_of_collected_cash`
- `test_instalment_dates_limits_and_a_repeated_proceed_are_rejected`

No scoring formula, dialogue threshold, sale price, or schema file was changed. The second-proceed assertion expects HTTP 422, `The conversation is not ready for a formal offer.`, because the session has already moved to `offer_stage`. The duplicate-key message is not reached.

## 8. Final status

**Asset Liquidation: passed.** 16 tests, 0 failed, 0 skipped. Coverage is in-memory service logic, a fake team lookup, an overridden TestClient, and SQL text. Live database coverage is absent.

**Borrower Recovery: passed.** 17 tests, 0 failed, 0 skipped. Coverage is in-memory service logic and SQL text for all six borrowers, question limits, skipped questions, offer validation, immediate-cash limits, instalment dates, counteroffers, agreements, scoring, closed sessions, duplicate requests, and team isolation. Future instalments were not counted as collected cash. Live database coverage is absent.

**Full backend suite: not fully green.** 148 passed, 5 skipped, 1 failed. The failure is the stale migration count in `test_real_files_and_checksum_drift`. It is not an asset-liquidation behavior failure and it is not a borrower scoring failure.
