# Round 3 episode engine — implementation report

## Existing architecture

Round 3 already had two borrower systems:

- The studio page (`BorrowerEpisodeScreen`) played a client-side story from `borrowerEpisodes.ts`, saved progress in `localStorage`, and allowed only three questions. Recovery numbers were hardcoded and then scaled in the browser. The six businesses on that screen were earlier aliases (Vance Atelier, Thorne Excavation, Selwyn Glassworks, Vane & Meridian Factors, Pendelton Skyroute, Blackwood Conservatory).
- The FastAPI borrower API (`/api/v1/round-3/borrowers`) was a different offer/counteroffer game. It stored trust, resistance, disclosure, and willingness, capped questions at three in the database, and scored immediate cash against a catalog benchmark. It did not play the b1/b2 episode tree.

Round 2 contracts already map stable keys `elara`, `rowan`, `mira`, `cassian`, `lyra`, and `dorian` onto `elara-vance`, `rowan-thorne`, `mira-selwyn`, `cassian-vane`, `lyra-pendelton`, and `dorian-blackwood`. Only `APPROVED` lines with principal greater than zero are unlocked. There is no Round 2 repayment ledger. Bank cash for Round 3 lives on `round3_financial_states.unrestricted_cash` and is credited through `round3_action_receipts` plus `round3_financial_ledger_entries`.

The old outstanding import used `total_repayment` from the contract. That path is now the Day-15 balance.

## Source script

`Round 3 Episode Scripts: Complete Version` was not in the repository and was not attached to the task. The engine therefore executes `episode-script-2026.11.16`, written from the specification's required beats, flags, branches, Lyra exception, and Dorian exception. The readable copy is `docs/round3/round3-episode-scripts.txt`. The Python source of truth is `Finquest_backend/app/round3/episodes/stories.py`. Organizer review of that wording is required before it is treated as the verbatim competition script. The state machine does not contain borrower-specific dialogue.

## What the engine does

Shared states: `ACTIVE_QUESTIONING`, `AWAITING_B1_CHOICE`, `AWAITING_B2_CHOICE`, `SETTLED`. A row is created on open, already in questioning, so a reload resumes the same episode.

Participants may ask zero to five of the shared prompts, once each, in any order, and may move on without asking. The server applies each question's trust, pressure, and flags once. Hidden b2 options are omitted until their flag exists. A guessed hidden id is rejected. A b2 option from another branch is rejected. A settled episode ignores a repeat of the same final option and rejects a different one.

b1 effects are fixed: empathetic trust +1 into `b2a`, clarity no change into `b2b`, firm pressure +2 into `b2c`. The selected b2 option sets the ending type. Trust and pressure only move the position inside that ending's range.

## Day-15 outstanding

```
accrued_interest = principal * (annual_interest_rate / 100) * (15 / 365)
outstanding = max(0, principal + accrued_interest - verified_payments)
```

`8` means 8 percent and is divided by 100 once. Interest is simple, not the full contractual interest, and not `monthly_instalment * remaining_months`. Money is quantized to 0.0001 at the accrued-interest and outstanding results. Payments are read from the first present key among `payments_received`, `actual_payments_received`, and `verified_payments`. Those keys are not added together. If none is present, payments are zero, because no repayment ledger exists. A fully repaid Day-15 balance is not opened as an episode.

Example at 8 percent and no payments: 100 G becomes 100.3288 G, not 19.06 G and not `total_repayment`.

## Trust, pressure, and recovery

```
position = 0.30
position += 0.20 if the selected b2 option is hidden
position += min(0.30, 0.10 * max(0, trust - 1))
position -= 0.10 * max(0, pressure - 1)
position += 0.10 if Lyra has capacity_admitted
position += 0.10 if Dorian has carts_sale
position = clamp(position, 0, 1)
recovery_ratio = range_min + position * (range_max - range_min)
```

Standard ranges: Good 0.75–0.90, Middle 0.45–0.60, Bad 0.15–0.30. Dorian has no Good range. His Middle range is 0.35–0.45 and his Bad range is 0.10–0.20.

Lyra's "realistic arrangement" on `b2a` is Middle. Dorian's maximum ending is Middle. His lump-sum, vague, soften, press, and hidden-C paths are Bad.

The documented trust-4 hidden path (two trust questions, empathetic b1, trust-earning hidden b2) produces position 0.80 and a Good ratio of 0.87, not 0.90. Lyra can add `capacity_admitted` and reach position 0.90, which is a Good ratio of 0.885. Position 1.00 is not reachable with the approved coefficients, so 90 percent is not reachable. Coefficients were not changed.

```
actual_recovered = min(outstanding * recovery_ratio, recovery_capacity, outstanding)
```

One hundred percent of `actual_recovered` is credited to unrestricted cash immediately. Future dates in a clause are narrative only. Delayed ledger memos are not written. Hidden choices do not add a separate cash bonus.

## Recovery capacity

Version `catalog-scaled-capacity-v1`.

The existing catalog realistic capacity is immediate cash plus expected inflow minus the obligation. That capacity is scaled by Day-15 outstanding divided by the catalog outstanding, then capped by the outstanding balance. It is not infinity and it is not a new invented schedule. Production uses this existing model. It does clip the new percentage ranges. See the simulation section. An organizer who wants Good cash to keep separating after the capacity ceiling needs to approve a different capacity version. Settled rows store `capacity_version`, so old results stay readable.

## Round 2 and the bank

Eligible borrowers come from the team's latest sealed `loan_contracts` / `loan_contract_lines`, matched by `borrower_key`. A zero or rejected line, including Dorian, creates no episode. Two teams with different Elara principals do not receive the same recovery.

Settlement locks the team liquidity row, inserts one `borrower_recovery` receipt keyed by the episode id, and adds the recovered amount to `unrestricted_cash` once. The Round 2 contract is not updated. A repeat request hits the receipt unique key and does not credit again.

The existing 50/30/20 borrower scorer still runs, fed only the immediate recovery. Its result is stored as `compatibility_score`. Unified scoring prefers that figure for a settled episode and does not publish the internal ending label. Narrative ending labels are not returned to participants.

## Frontend

The studio layout, parchment, portrait, question drawer, choice stack, and settlement stamp are unchanged. The screen now:

- opens or resumes `POST /api/v1/round-3/episodes/{borrower_id}`
- renders only the options and question prompts the server returns
- shows the five-question limit from `question_limit`
- shows the scripted answer only after the question is accepted
- credits the receipt's recovered amount, with remaining outstanding beside it
- uses one gold stamp for every settlement, so Good, Middle, and Bad are not color-coded
- reloads a settled episode onto the receipt

Desk names now match the six canonical businesses. The old local episode tree is no longer the live source. Progress is no longer stored as the authority in `localStorage`.

## API

All routes use the existing Round 3 access check and the caller's team. The client cannot submit trust, pressure, flags, a ratio, or an amount.

- `GET /api/v1/round-3/episodes`
- `POST /api/v1/round-3/episodes/{borrower_id}`
- `POST /api/v1/round-3/episodes/{borrower_id}/questions`
- `POST /api/v1/round-3/episodes/{borrower_id}/proceed`
- `POST /api/v1/round-3/episodes/{borrower_id}/choices`

The participant payload is a whitelist. A test walks it and fails if trust, pressure, flags, ending type, ratio, capacity, or hidden requirements appear. Episode tables are granted to `service_role` only, with no participant select policy, so PostgREST cannot read the private columns.

## Story coverage

All six borrowers load their own opening, five answers, three b1 lines, three branch reactions, six ordinary b2 lines, and three hidden lines. Hidden unlocks:

| Borrower | Hidden A (`b2a`) | Hidden B (`b2b`) | Hidden C (`b2c`) |
|---|---|---|---|
| Elara | `guild_payment` from Q1 | `fabric_stock` from Q4 | `silk_deposit` from Q5 |
| Rowan | `pending_assay` from Q1 | `idle_equipment` from Q4 | `pump_bill` from Q2 |
| Mira | `lean_months` from Q1 | `stable_stock` from Q4 | `storage_cost` from Q2 |
| Cassian | `invoice_due` from Q1 | `research_buyer` from Q4 | `component_cost` from Q2 |
| Lyra | `delivery_date` from Q1 | `watch_stock` from Q4 | `machine_cost` from Q2 |
| Dorian | `gross_vs_real` from Q3 | `named_client` from Q1 | `supplier_pressure` from Q2 |

Q3 sets `cause_known` and trust +1 for every borrower. Q5 sets `realistic_figure` and trust +1. Lyra's Q5 also sets `capacity_admitted`. Dorian's Q4 sets `carts_sale`. The other questions set the unlock flag and no trust. The thirty answer texts are in `docs/round3/round3-episode-scripts.txt`. Validation refuses a missing node, a second hidden option, a Good ending on Dorian, or a Good ending on Lyra's realistic `b2a` line.

## Files

New:

- `Finquest_backend/app/round3/episodes/__init__.py`
- `Finquest_backend/app/round3/episodes/formula.py`
- `Finquest_backend/app/round3/episodes/capacity.py`
- `Finquest_backend/app/round3/episodes/stories.py`
- `Finquest_backend/app/round3/episodes/engine.py`
- `Finquest_backend/app/round3/episodes/service.py`
- `Finquest_backend/app/round3/episodes/memory.py`
- `Finquest_backend/app/round3/episodes/repository.py`
- `Finquest_backend/app/api/v1/round3_episodes.py`
- `Finquest_backend/supabase/migrations/20261116000400_round3_episode_engine.sql`
- `Finquest_backend/tests/test_round3_episode_engine.py`
- `docs/round3/round3-episode-scripts.txt`

Changed:

- `Finquest_backend/app/api/router.py`
- `Finquest_backend/app/round3/borrowers/round2_bridge.py`
- `Finquest_backend/app/repositories/round3_scoring.py`
- `Finquest_backend/tests/test_round2_round3_bridge.py`
- `Finquest_Frontend/frontend/src/lib/api/client.ts`
- `Finquest_Frontend/frontend/src/features/round-three/studio/constants.ts`
- `Finquest_Frontend/frontend/src/features/round-three/studio/components/BorrowerEpisodeScreen.tsx`

Round 2 scoring and contract rows were not modified. The legacy offer API remains in place for its existing tests. The studio no longer drives that API.

## Database

Migration `20261116000400_round3_episode_engine.sql` adds `round3_episode_runs` and `round3_episode_events`. One row per team and borrower. Settled rows must have a completion time. Recovered amount cannot exceed outstanding or capacity. Private calculation JSON stays on the row. It was not applied to a live database.

## Tests actually run

Backend, from `Finquest_backend` with `.venv`:

- `tests/test_round3_episode_engine.py`, `tests/test_round2_round3_bridge.py`, `tests/test_round2_funded_unlock.py`, `tests/test_borrower_negotiation.py`, `tests/test_borrower_question_limits.py`
- Result: **57 passed** in 17.07s

The episode file covers all six scripts, all thirty answers, Lyra and Dorian exceptions, zero through five questions, a sixth and a duplicate rejection, hidden lock and forged-id rejection, wrong-branch rejection, reload, duplicate credit, unfunded denial, question order, Day-15 scaling, the 0.80 / 0.87 example, range edges, capacity and outstanding clips, Elara Good / Middle / Bad, Dorian best Middle and worst Bad, immediate credit, and a public-payload leak check.

Exhaustive simulation, principal 100 G at 8 percent, no payments, every question subset, every b1, every legal b2: **1 passed** in 8.56s. Every ratio stayed inside its ending range. No recovered amount exceeded capacity or outstanding. Dorian never produced Good.

Frontend, from `Finquest_Frontend/frontend`:

- `npm run typecheck`: **passed**
- `npm test`: **63 passed, 1 failed**. The failure is `tests/round-two-replacement.test.tsx` (`persists borrower investigation answers in the revisioned backend draft`, expected investigation answer `'24'`, received `undefined`). That Round 2 draft test was not part of this change.
- `npm run build`: **passed** (Next.js 16.4.2 compiled, typecheck finished, 12 static pages generated)

A logged-in browser pass of Round 3 was not completed. The dev server is on `http://localhost:3000`, and the episode screen requires an authenticated team with a sealed Round 2 contract.

## Best and worst on a 100 G, 8 percent, unpaid loan

Day-15 outstanding is 100.3288 G.

| Borrower | Best ending | Best ratio | Best cash | Best path | Worst ending | Worst ratio | Worst cash | Capacity |
|---|---|---:|---:|---|---|---:|---:|---:|
| Elara | Good | 0.8700 | 52.6727 | Q1, Q3, Q5, empathetic, hidden A | Bad | 0.1500 | 15.0493 | 52.6727 |
| Rowan | Good | 0.8700 | 53.2996 | Q1, Q3, Q5, empathetic, hidden A | Bad | 0.1500 | 15.0493 | 53.2996 |
| Mira | Good | 0.8700 | 45.4119 | Q1, Q3, Q5, empathetic, hidden A | Bad | 0.1500 | 15.0493 | 45.4119 |
| Cassian | Good | 0.8700 | 47.6562 | Q1, Q3, Q5, empathetic, hidden A | Bad | 0.1500 | 15.0493 | 47.6562 |
| Lyra | Good | 0.8850 | 68.7969 | Q1, Q3, Q5, empathetic, hidden A | Bad | 0.1500 | 15.0493 | 68.7969 |
| Dorian | Middle | 0.4400 | 44.1447 | Q3, Q4, Q5, empathetic, hidden A | Bad | 0.1000 | 10.0329 | 47.4282 |

Elara, Rowan, Mira, Cassian, and Lyra all have a catalog capacity ratio below 0.75. Every Good ratio from 0.75 upward is clipped to that capacity, so those Good paths pay the same cash. A high Middle can also reach Elara, Rowan, Mira, and Cassian's ceiling, because Middle extends to 0.60 and their ceilings are about 0.45–0.53. Lyra's ceiling is about 0.686, so her Middle (max 0.60) still pays less than a clipped Good. Dorian's best Middle, 0.44, is under his capacity, so his best and worst cash differ without clipping. Changing the principal, rate, or recorded payments changes the outstanding and therefore the cash. The ratio does not.

## Mismatches left for the organizer

- The verbatim episode script file was not supplied. Replace `stories.py` if the official sentences differ. Do not change the coefficients to chase 90 percent.
- The supplied narrative said the best three-question strategy reaches the top of Good. With the approved formula the best standard position is 0.80, which is 87 percent of a 75–90 range. Lyra's extra flag reaches 88.5 percent. Ninety percent was not forced.
- Story lines that mention a later Guild payment, assay date, delivery, or spring receipt describe a date. They are not booked as money already received.
- The old "month 4" outstanding and the 19.06 G example are not used.
- There is no 70/30 or 50/50 payout.
- Capacity clipping, above, is a consequence of the existing catalog. It needs an explicit decision if Good must always pay more cash than Middle for every borrower.

## Deployment, not executed

1. Apply `Finquest_backend/supabase/migrations/20261116000400_round3_episode_engine.sql` on the Render database. Do not edit settled rows by hand.
2. Deploy the FastAPI service. Episode routes are on the existing `/api/v1` router.
3. Deploy the Next.js app to Vercel.
4. Confirm a team with a sealed Round 2 contract sees only its funded borrowers, can ask five questions, and receives one cash credit per settlement.
5. Leave the legacy offer tables in place. They are not rewritten by this migration.
