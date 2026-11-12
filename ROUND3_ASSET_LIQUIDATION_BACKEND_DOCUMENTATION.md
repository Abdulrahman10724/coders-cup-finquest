# Round 3 Asset Liquidation — Backend

This document describes the asset-liquidation sub-round that is implemented in the FinQuest API. It covers only that sub-round. Borrower recovery and the other Round 3 stations were left as they were.

## 1. FinQuest and Round 3 context

FinQuest is a Gringotts banking simulation. Teams clean records in Round 1, allocate loans in Round 2, and then face a liquidity crisis in Round 3.

Round 3 already has one crisis session per team. That session stores cash on `round3_financial_states` and posts every financial effect to `round3_financial_ledger_entries`. Asset liquidation uses that same cash balance and that same ledger. It does not create a second liquidity account.

A team must already have an initialized Round 3 session before it can open the marketplace. Session creation still requires a finalized Round 2 contract, which is the existing Round 3 rule.

The seeded marketplace is attached to the crisis content key `round-3-crisis-test`. The content file for that scenario is still marked `test`, so the API returns 403 until organizers publish it and open the round.

## 2. Gameplay and rules

Participants see the same 10 assets. Each team has its own investigation credits and sale state.

| Rule | Default |
| --- | --- |
| Assets in the marketplace | 10 |
| Investigation credits | 5 |
| Maximum distinct sales | 3 |
| Minimum sales required to complete | 1 |
| Evaluation horizon | 2 years |
| Liquidity target | unset (`null`) until organizers configure it |

Investigation is optional. The first investigation of an asset spends one credit. Opening that same asset again is free and returns the same authored report. A sixth distinct asset is rejected. Credits are not worth competition points.

A sale is permanent for that team. The same asset cannot be sold twice, and a sold asset cannot be restored. The team may sell an asset it has not investigated. Client-supplied prices are ignored.

The team completes the sub-round by calling the completion endpoint after at least one sale. Completion is idempotent. After completion, that team cannot investigate or sell any further asset, so the stored result stays tied to the sales already made.

While the catalog status is `closed`, or the Round 3 session is `finalized`, reads still work and new investigations, previews, sales, and completion are rejected.

These defaults live on `round3_liquidation_catalogs` and can be changed per scenario key. The numbers above are the asset-liquidation brief, written as the seed for `round-3-crisis-test`.

## 3. Backend architecture and integration

The API follows the existing FastAPI layout.

| Piece | Role |
| --- | --- |
| `app/round3/liquidation_catalog.py` | The 10 authored assets and the indicator thresholds |
| `app/round3/liquidation_rules.py` | Pure formulas: indicators, quotes, reports, evaluation |
| `app/round3/asset_liquidation.py` | Rules for credits, sales, completion, and public responses |
| `app/repositories/asset_liquidation.py` | PostgreSQL reads and the atomic sale write |
| `app/api/v1/asset_liquidation.py` | HTTP routes under `/api/v1/round-3` |
| `tests/asset_liquidation_memory.py` | Transactional in-memory store used by the behavior tests |

A successful sale, inside one database transaction:

1. Takes a per-team advisory lock (`pg_advisory_xact_lock`).
2. Locks the team's crisis session and financial state (`FOR UPDATE`).
3. Inserts a `round3_action_receipts` row.
4. Inserts an immutable `round3_asset_sales` snapshot.
5. Marks that team's asset `sold`.
6. Adds the server-side net proceeds to `unrestricted_cash`.
7. Adds any positive immediate loss to `realized_losses`.
8. Increments `state_revision` so an in-flight crisis commit cannot overwrite the cash change with a stale snapshot.
9. Inserts one `asset_liquidation` ledger credit.
10. Upserts the team's objective evaluation row.

If any step fails, the transaction rolls back the receipt, the sale, the status, the cash movement, and the ledger line together.

Available liquidity is the existing Round 3 formula from `app/round3/engine.py`:

```text
available_liquidity = unrestricted_cash + unallocated_round2_reserve - committed_liquidity
```

Sale proceeds are added only to `unrestricted_cash`, so available liquidity rises by the same amount. Restricted cash is unchanged.

The living-vault emergency auction remains a separate station. It can still sell the authored auction keys `archive-bond` and `dragon-note`. Those keys are not part of this 10-asset marketplace, and an auction sale does not consume one of the three marketplace sales. Both paths credit the same `unrestricted_cash`. Using both in one crisis would stack proceeds. That interaction is unresolved and is listed in section 17.

## 4. Models and fields

Migration: `Finquest_backend/supabase/migrations/20261112000100_round3_asset_liquidation.sql`.

All five tables have row-level security enabled. `anon` and `authenticated` have no privileges. The API uses the server database role, and every query is filtered by the authenticated user's team. Hidden asset economics are therefore not readable through the participant database role.

### `round3_liquidation_catalogs`

One row per scenario content key.

| Field | Meaning |
| --- | --- |
| `scenario_key` | Matches `competition_content_versions.content_key`. Seeded as `round-3-crisis-test`. |
| `status` | `open` or `closed`. |
| `liquidity_target` | Nullable. No target is seeded. |
| `evaluation_horizon_years` | Default 2. Must be at least 1. |
| `investigation_limit` | Default 5. |
| `max_sales` | Default 3. |
| `min_sales_for_completion` | Default 1. Must be less than or equal to `max_sales`. |
| `updated_at` | Last control change. |

### `round3_liquidation_assets`

The shared scenario. Every team reads these rows. Indicators are not stored; they are derived on read so they cannot drift from the amounts.

| Field | Meaning |
| --- | --- |
| `id` | Stable UUID. |
| `scenario_key` | Catalog key. |
| `asset_key` | Public asset id, for example `silver-bullion`. |
| `name`, `category`, `description` | Public card text. |
| `book_value`, `net_selling_price` | Public money amounts. |
| `annual_income`, `annual_maintenance` | Hidden until that team investigates the asset. |
| `operational_dependency`, `operational_impact` | Authored integers from 0 through 5. Hidden as numbers. Dependency drives one public indicator. |
| `operational_importance`, `sale_consequences`, `obligations` | Hidden report text. `obligations` is null when there is no contract. |
| `expected_direction`, `market_conditions` | Hidden outlook text. |
| `future_growth_rate` | Hidden annual rate. May be negative. |
| `market_uncertainty` | Authored boolean. Hidden as a boolean; it drives one public indicator. |
| `active` | Inactive assets are omitted from the list and cannot be sold. |
| `sort_order` | Display order 1 through 10. |

### `round3_team_asset_states`

Per team and asset.

| Field | Meaning |
| --- | --- |
| `team_id`, `asset_id` | Unique together. |
| `is_investigated`, `investigated_at` | Both are set together on the first investigation. |
| `sale_status` | `available` or `sold`. |
| `sold_at` | Set only when status is `sold`. |
| `created_at`, `updated_at` | Row timestamps. |

An update trigger rejects any attempt to move a sold row back to `available` or to change `sold_at`.

### `round3_asset_sales`

Immutable sale snapshot. Update and delete are rejected by trigger.

| Field | Meaning |
| --- | --- |
| `id` | Sale id returned to the team. |
| `team_id`, `asset_id` | Unique together. This is the duplicate-sale constraint. |
| `session_id`, `receipt_id` | Ties the sale to the crisis session and its action receipt. The receipt must belong to that same session. |
| `book_value_snapshot`, `sale_price_snapshot`, `immediate_loss_snapshot` | Values copied at sale time. |
| `annual_income_snapshot`, `annual_maintenance_snapshot`, `annual_net_contribution_snapshot` | Hidden economics copied at sale time. |
| `operational_impact_snapshot`, `future_growth_rate_snapshot` | Copied at sale time. |
| `idempotency_key` | Unique per team. |
| `sold_at` | Sale timestamp. |

### `round3_asset_liquidation_evaluations`

One current evaluation per team and scenario. It is rewritten as sales are added and marked complete on completion. The sale snapshots remain the historical source. The read API recomputes sacrifice metrics from those snapshots and recomputes the liquidity gap from current available liquidity, so a later movement by another Round 3 station updates the gap without changing the sale consequences.

| Field | Meaning |
| --- | --- |
| `team_id`, `scenario_id` | Unique together. |
| `session_id` | Session current at the last write. |
| `total_net_cash_raised` | Sum of snapshot sale prices. |
| `total_immediate_book_value_loss` | Sum of snapshot immediate losses. May be negative if a sale price ever exceeds book. |
| `annual_income_sacrificed` | Sum of snapshot annual income. |
| `annual_maintenance_cost_saved` | Sum of snapshot annual maintenance. |
| `annual_net_contribution_sacrificed` | Sum of snapshot net contribution. May be negative. |
| `horizon_years` | Catalog horizon at calculation time. |
| `horizon_net_contribution_sacrificed` | Annual net contribution times the horizon. Growth is not applied. |
| `operational_impact` | Sum of snapshot operational-impact integers. |
| `assets_sold` | Count of sale rows. |
| `remaining_liquidity_gap` | Gap stored at the last write. Null when no target is configured. |
| `is_complete`, `completed_at` | Set together when the team completes. |
| `updated_at` | Last recalculation write. |

The existing ledger row for each sale is:

| Ledger column | Value |
| --- | --- |
| `entry_type` | `asset_liquidation` |
| `resource_key` | Public asset id |
| `amount` | Net proceeds |
| `direction` | `credit` |
| `created_at` | Posting timestamp |
| `metadata.team_id` | Team id |
| `metadata.round_id` | Round id from the crisis scenario |
| `metadata.scenario_id` | Scenario id |
| `metadata.transaction_type` | `asset_liquidation` |
| `metadata.asset_id` | Public asset id |
| `metadata.sale_id` | Sale id |
| `metadata.book_value`, `net_selling_price`, `immediate_loss` | Snapshot amounts as strings |

The action receipt stores the liquidity quote before and after the sale. Its idempotency key is the same key as the sale, so a key already used for another Round 3 action is rejected.

## 5. Investigation logic and credits

Credits are counted as the number of this team's investigated assets in the released scenario. The count is checked after the team advisory lock.

- Unknown asset: 404.
- Inactive asset: 422.
- Already investigated: the stored report is returned, `credit_consumed` is false, and the remaining-credit count is unchanged.
- New asset while credits remain: one row is inserted or updated, one credit is spent, and the same authored report is returned.
- New asset at the limit: 422, `Investigation credits are exhausted.` The asset stays locked.
- Another team has its own rows and its own count.

The report is built from the catalog row. It is not generated at runtime. Repeating the request returns the same three sections:

- `financial_performance`: annual income, annual maintenance, annual net contribution.
- `operational_dependency`: operational importance, consequences of selling, existing obligations or null.
- `future_outlook`: expected direction, market conditions, future growth rate, market-uncertainty flag.

## 6. Indicator generation and thresholds

Indicators are derived in this order. A card shows a label only when the test is true.

| Label | Rule |
| --- | --- |
| Income-generating | `annual_income >= 10.0000` |
| High maintenance | `annual_maintenance >= 20.0000` |
| Operational dependency | `operational_dependency >= 4` on the authored 0–5 scale |
| Market uncertainty | `market_uncertainty` is true |
| Future growth | `future_growth_rate >= 0.0500` (5 percent a year) |
| Existing obligations | `obligations` is non-empty |

The 0–5 scale is descriptive: 0 none, 1 minimal, 2 limited, 3 moderate, 4 high, 5 critical. The integer is the authored input. The sentences in the report explain it. Operational impact uses the same 0–5 scale and is summed as a raw metric. It is not a point score.

Thresholds are absolute. They do not depend on the other assets in the list and they are not randomized.

Assets with no label are still valid. The Golden Astrolabe and the silver bullion are below every threshold. Their cards show an empty indicator list, which tells the participant that none of these flags fired.

## 7. Sale preview and permanent sale

Preview and sale both refuse a closed sub-round, a finalized session, a completed team, an inactive asset, an unknown asset, a duplicate sale, and a fourth sale.

Preview returns the server book value, net proceeds, and immediate loss. It writes nothing. A request body may include `offered_price` or `book_value`; both are discarded.

Sale requires `idempotency_key`. Any prices in the body are discarded. The proceeds are `net_selling_price` from the asset row at that moment, copied onto the sale.

Immediate loss:

```text
immediate_loss = book_value - net_selling_price
```

The same idempotency key and the same asset return the original sale with `idempotent_replay: true` and `liquidity_credited: false`. The same key for a different asset returns 409. A new key for an asset that is already sold returns 422.

After three successful sales, another sale returns 422 and does not move cash.

## 8. Liquidity integration and ledger

`GET /api/v1/round-3/liquidity` reads the team's current crisis state.

```text
current_liquidity = unrestricted_cash + unallocated_round2_reserve - committed_liquidity
remaining_liquidity_gap = max(0, liquidity_target - current_liquidity)    when a target is set
remaining_liquidity_gap = null                                            when liquidity_target is null
```

The response also includes investigated assets, credits remaining, assets sold, sale allowance remaining, the horizon, the sub-round status, and whether this team has completed.

There is no seeded target and no seeded opening balance on the liquidation tables. Opening liquidity is whatever the crisis session already holds. The narrative example of liquidity falling from 700 G to 100 G is not encoded.

Positive immediate loss is also added to `realized_losses`, which matches the existing crisis engine's treatment of an asset sale. A negative immediate loss (a sale above book) would not reduce `realized_losses`, because that column cannot go below zero. The evaluation snapshot still stores the signed loss. Every seeded asset sells at or below book, so the two figures match for this scenario.

## 9. Financial formulas and worked examples

```text
immediate_loss = book_value - net_selling_price
annual_net_contribution = annual_income - annual_maintenance
annual_net_contribution_sacrificed = sum of sold assets' annual net contribution
horizon_net_contribution_sacrificed = annual_net_contribution_sacrificed * evaluation_horizon_years
operational_impact = sum of sold assets' operational_impact
total_net_cash_raised = sum of sold assets' net selling prices
total_immediate_book_value_loss = sum of sold assets' immediate losses
```

Negative net contribution is preserved. Selling a loss-making asset makes `annual_net_contribution_sacrificed` negative, which means the bank gives up a negative contribution and its annual position improves by that amount.

Growth is stored on the asset and shown after investigation. It is not multiplied into the horizon metric. Applying growth would be a scoring rule that has not been approved.

**Formula check.** Book 500 G and sale price 400 G produce an immediate loss of 100 G.

**Bullion sale against an existing balance.** Unrestricted cash 80, Round 2 reserve 20, committed liquidity 5. Available liquidity before the sale is 95. The bullion's server price is 185, so available liquidity after the sale is 280. Unrestricted cash becomes 265. The reserve and the committed amount stay 20 and 5. Realized losses increase by the 15 G book loss. A repeated call with the same idempotency key leaves liquidity at 280 and leaves a single ledger credit of 185.

**Loss-making warehouse.** Book 190, sale 150, immediate loss 40. Annual income 6, maintenance 31, annual net contribution −25. Over the default 2-year horizon the sacrificed net contribution is −50. Operational impact is 1. Starting from available liquidity of 100 and a configured target of 400, liquidity after the sale is 250 and the gap is 150. The target of 400 in this example is a test input, not the seeded competition target.

**Bullion and warehouse together.** Cash raised 335. Immediate book loss 55. Income sacrificed 6. Maintenance saved 33. Annual net contribution sacrificed −27. Two-year horizon result −54. Operational impact 2. Assets sold 2. From a starting liquidity of 100 the balance becomes 435. Against a target of 400 the gap is 0.

**Dragon egg, used by the completion test.** Income 0, maintenance 36, net contribution −36, two-year result −72.

Changing the catalog row after a sale does not change these figures. The evaluation reads the sale snapshots.

## 10. Evaluation metrics and pending scoring

The objective metrics stored and returned are:

1. Total net cash raised.
2. Total immediate book-value loss.
3. Annual income sacrificed.
4. Annual maintenance cost saved.
5. Annual net contribution sacrificed.
6. Operational impact (sum of the authored 0–5 impacts).
7. Number of assets sold.
8. Remaining liquidity gap.

The payload also includes `horizon_years` and `horizon_net_contribution_sacrificed`. `scoring_status` is `pending_approval`. No weights, ranks, or investigation points are calculated.

Two teams that sell the same assets get the same sacrifice metrics even if they investigated different assets. Investigation is not an input to evaluation.

`GET /api/v1/round-3/assets/evaluation` returns those aggregates for the caller's own sales. It does not return per-asset hidden reports. With a single sale, the aggregate equals that asset's hidden annual figures. That inference is a limit of publishing an aggregate, and it is called out in section 17. Unsold assets stay hidden.

`POST /api/v1/round-3/assets/complete` requires at least `min_sales_for_completion` sales, stores `is_complete`, and returns the same metrics. A second call returns `idempotent_replay: true` and does not post cash.

## 11. API endpoints

All routes are under `/api/v1`, which is the existing prefix. These are the project equivalents of `/rounds/3/...`.

| Method and path | Behavior |
| --- | --- |
| `GET /api/v1/round-3/assets` | Ten public cards, credits, and sale allowance. |
| `GET /api/v1/round-3/assets/{asset_id}` | One card. The report is included only after that team has investigated it. |
| `POST /api/v1/round-3/assets/{asset_id}/investigate` | Spends a credit or reopens for free. |
| `POST /api/v1/round-3/assets/{asset_id}/sale-preview` | Quote only. Body optional. |
| `POST /api/v1/round-3/assets/{asset_id}/sell` | Confirmed sale. Body requires `idempotency_key`. |
| `GET /api/v1/round-3/liquidity` | Current shared liquidity, target, gap, credits, sales. |
| `GET /api/v1/round-3/assets/evaluation` | Objective metrics. |
| `POST /api/v1/round-3/assets/complete` | Completes the sub-round for this team. |

Every route requires `Authorization: Bearer <Supabase access token>`. The team id is taken from `team_members` for that user. A body field named `team_id` is rejected with 422.

Money is returned as decimal strings with four places, matching the rest of Round 3.

**List, abridged.**

```http
GET /api/v1/round-3/assets
Authorization: Bearer <access-token>
```

```json
{
  "assets": [
    {
      "asset_id": "golden-astrolabe",
      "name": "The Golden Astrolabe",
      "category": "Magical Artefacts",
      "description": "A sealed celestial instrument held since a nineteenth-century estate foreclosure. It is a display asset and is not used to move or count customer gold.",
      "book_value": "380.0000",
      "net_selling_price": "320.0000",
      "immediate_loss": "60.0000",
      "indicators": [],
      "investigation_status": "locked",
      "sale_status": "available"
    }
  ],
  "investigation_credits_remaining": 5,
  "investigation_limit": 5,
  "assets_sold": 0,
  "sale_allowance_remaining": 3,
  "max_sales": 3,
  "minimum_sales_for_completion": 1,
  "subround_status": "open"
}
```

**Investigate.**

```http
POST /api/v1/round-3/assets/diagon-real-estate/investigate
Authorization: Bearer <access-token>
```

```json
{
  "asset_id": "diagon-real-estate",
  "credit_consumed": true,
  "investigation_credits_remaining": 4,
  "report": {
    "financial_performance": {
      "annual_income": "48.0000",
      "annual_maintenance": "18.0000",
      "annual_net_contribution": "30.0000"
    },
    "operational_dependency": {
      "operational_importance": "Limited. This is an investment property. Branch operations do not run from the shop.",
      "consequences_of_selling": "The bank stops receiving 48 G of annual rent and stops spending 18 G on upkeep. Net rent given up is 30 G a year. The tenant stays under the transferred lease.",
      "existing_obligations": "A five-year shop lease has three years left. The lease transfers to the buyer, and Gringotts must give the tenant 30 days' notice."
    },
    "future_outlook": {
      "expected_financial_direction": "Rent is expected to rise by 6% a year from the current 48 G. That growth is lost if the freehold is sold.",
      "market_conditions": "The authored crisis price is 360 G against a 450 G book. Demand for the alley shop is treated as stable.",
      "future_growth_rate": "0.0600",
      "market_uncertainty": false
    }
  }
}
```

**Preview.** The offered price is ignored.

```http
POST /api/v1/round-3/assets/silver-bullion/sale-preview
Authorization: Bearer <access-token>
Content-Type: application/json

{"offered_price": "1.00", "book_value": "9999"}
```

```json
{
  "asset_id": "silver-bullion",
  "book_value": "200.0000",
  "net_proceeds": "185.0000",
  "immediate_loss": "15.0000",
  "state_changed": false
}
```

**Sell.**

```http
POST /api/v1/round-3/assets/silver-bullion/sell
Authorization: Bearer <access-token>
Content-Type: application/json

{"idempotency_key": "83000000-0000-4000-8000-000000000099", "offered_price": "1.00"}
```

```json
{
  "sale_id": "<uuid>",
  "asset_id": "silver-bullion",
  "book_value": "200.0000",
  "net_proceeds": "185.0000",
  "immediate_loss": "15.0000",
  "liquidity_before": "100.0000",
  "liquidity_after": "285.0000",
  "liquidity_credited": true,
  "idempotent_replay": false,
  "sale_status": "sold",
  "assets_sold": 1,
  "sale_allowance_remaining": 2
}
```

`liquidity_before` and `liquidity_after` in that example assume the session's available liquidity was 100 before the sale. A replay returns the same `sale_id`, `liquidity_credited: false`, and `idempotent_replay: true`.

**Liquidity.**

```json
{
  "current_liquidity": "285.0000",
  "liquidity_target": null,
  "remaining_liquidity_gap": null,
  "assets_investigated": 0,
  "investigation_credits_remaining": 5,
  "investigation_limit": 5,
  "assets_sold": 1,
  "sale_allowance_remaining": 2,
  "max_sales": 3,
  "minimum_sales_for_completion": 1,
  "subround_status": "open",
  "evaluation_horizon_years": 2,
  "completed": false
}
```

**Evaluation after the warehouse sale, with a configured target of 400 and starting liquidity of 100.**

```json
{
  "total_net_cash_raised": "150.0000",
  "total_immediate_book_value_loss": "40.0000",
  "annual_income_sacrificed": "6.0000",
  "annual_maintenance_cost_saved": "31.0000",
  "annual_net_contribution_sacrificed": "-25.0000",
  "horizon_years": 2,
  "horizon_net_contribution_sacrificed": "-50.0000",
  "operational_impact": "1.0000",
  "assets_sold": 1,
  "remaining_liquidity_gap": "150.0000",
  "completed": false,
  "scoring_status": "pending_approval"
}
```

Common errors:

| Status | When |
| --- | --- |
| 401 | Missing or invalid bearer token. |
| 403 | User has no active team, or Round 3 is not published and open. |
| 404 | Unknown or inactive asset on read, or the crisis session has not been initialized. |
| 409 | Idempotency key reused for a different asset or an existing crisis action. |
| 422 | Credit limit, sale limit, duplicate sale, inactive sale, closed sub-round, finalized session, completion too early, or a completed team trying to act again. |

## 12. Authorization, transactions, and idempotency

- The bearer token is verified with Supabase Auth, the same dependency used by the rest of the API.
- `team_id` comes from `team_members` joined to an active team. The client cannot name another team.
- Asset lists, investigations, sales, evaluations, and liquidity reads all use that team id.
- Team A's sale updates Team A's `unrestricted_cash` only. Team B's session, investigated set, and sale rows stay unchanged.
- The sale write uses `with connection.transaction()`, a per-team advisory lock, `SELECT … FOR UPDATE` on the session and financial state, and unique constraints on `(team_id, asset_id)` and `(team_id, idempotency_key)`.
- The receipt table's existing unique `(team_id, idempotency_key)` also blocks reuse of a key that already posted some other Round 3 action.
- Concurrent calls are serialized per team by the advisory lock. The unique sale constraint is the backstop if two writers ever pass the in-memory check.
- A thrown error inside the transaction rolls the sale, the status, and the cash posting back together. The behavior tests force a ledger failure after the sale row is staged and then observe an empty sale list, an unsold asset, and an unchanged balance.

## 13. Seed data for all 10 assets

All ten rows are active and belong to `round-3-crisis-test`. Amounts are Galleons. Indicators below are the derived labels, not a stored column.

| Asset id | Name | Category | Book | Sale | Loss | Income | Maintenance | Net | Dep. | Impact | Growth | Uncertain | Obligations | Indicators |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| `golden-astrolabe` | The Golden Astrolabe | Magical Artefacts | 380 | 320 | 60 | 0 | 12 | −12 | 1 | 1 | 0 | no | no | none |
| `silver-bullion` | Goblin-Forged Silver Bullion | Collectibles | 200 | 185 | 15 | 0 | 2 | −2 | 2 | 1 | 1% | no | no | none |
| `diagon-real-estate` | Commercial Deed — #12 Horizont Alley | Real Estate | 450 | 360 | 90 | 48 | 18 | 30 | 2 | 2 | 6% | no | lease, 3 years left | Income-generating; Future growth; Existing obligations |
| `dragon-egg` | Hungarian Horntail Unhatched Egg | Magical Artefacts | 320 | 250 | 70 | 0 | 36 | −36 | 1 | 2 | 0 | yes | creature permit | High maintenance; Market uncertainty; Existing obligations |
| `flamel-crucibles` | Nicolas Flamel Tribute Alchemical Vats | Banking Equipment | 260 | 215 | 45 | 36 | 22 | 14 | 3 | 3 | 2% | no | St Mungo's contract, 14 months | Income-generating; High maintenance; Existing obligations |
| `ministry-bonds` | Ministry of Magic 4% Perpetual Consols | Investments | 280 | 230 | 50 | 11.20 | 0 | 11.20 | 1 | 1 | 0 | no | no | Income-generating |
| `phoenix-feathers` | Parcel of Fawkes Ancestral Feathers | Collectibles | 160 | 140 | 20 | 8 | 4 | 4 | 1 | 1 | 3% | yes | no | Market uncertainty |
| `mine-cart-fleet` | Subterranean Vault Mine Carts (x6) | Banking Equipment | 120 | 90 | 30 | 0 | 24 | −24 | 5 | 5 | 0 | no | guild contract, not transferable | High maintenance; Operational dependency; Existing obligations |
| `ledger-presses` | Goblin Certified Ledger Press Battery | Banking Equipment | 540 | 410 | 130 | 22 | 35 | −13 | 5 | 5 | 1% | no | 18-month non-transfer covenant | Income-generating; High maintenance; Operational dependency; Existing obligations |
| `knockturn-warehouse` | Knockturn Warehouse Leasehold | Real Estate | 190 | 150 | 40 | 6 | 31 | −25 | 1 | 1 | −8% | yes | ward-tax through this quarter only | High maintenance; Market uncertainty; Existing obligations |

The Ministry coupon is 4 percent of the 280 book value, which is 11.20. Catalog validation checks that equality at import.

The eight names that already appear in the local frontend catalog use the same book and sale amounts. Two further assets, the ledger presses and the Knockturn warehouse, bring the marketplace to 10. The mine carts are operationally critical in this scenario: they are the only fleet between the lower vaults and the payment hall. That is a different operational reading from the local frontend copy that describes them as surplus. The backend catalog is the source of truth for this sub-round.

Full report sentences are in `liquidation_catalog.py` and in the migration inserts. They are fixed text, not generated per request.

Stable asset UUIDs are `71000000-0000-4000-8000-000000000001` through `...0010`, in sort order.

## 14. Testing results

Command, from `Finquest_backend`, using the existing virtualenv:

```text
.\venv\Scripts\python.exe -m pytest -q
```

Result on 12 November 2026:

```text
127 passed, 5 skipped, 1 warning in 13.27s
```

The five skips are pre-existing environment skips, not asset-liquidation failures:

- `tests/test_execution_io.py`: symlinks are unavailable on this Windows account.
- `tests/test_sandbox_integration.py`: four tests skipped because the Docker CLI is not installed.

`tests/test_asset_liquidation.py` is 15 passed. Those tests cover:

- All 10 cards, public fields, hidden report text, and the indicator thresholds, including the boundary just below and at each cutoff.
- The 500 − 400 = 100 loss example, and a negative net contribution that stays negative over a 2-year horizon.
- First investigation, all three report sections, free reopen with an identical report, rejection of the sixth asset, and independent team credit pools.
- Preview leaving a byte-for-byte unchanged store.
- A sale that increases unrestricted cash by the server price exactly once, including a second call with the same idempotency key.
- Duplicate sale, idempotency-key mismatch, fourth sale, and sale of an asset that was never investigated.
- A forced failure after the sale row is staged. The sale, the sold status, and the cash balance all roll back. A later sale then succeeds.
- Eight concurrent distinct sale requests producing one sale and one ledger credit. Eight concurrent requests with one shared idempotency key producing one sale id and one credit.
- Snapshot stability after the catalog row is edited, a live liquidity gap that moves when another cash posting changes the session, and equal metrics for two teams that investigated different assets and sold the same one.
- Completion rejected at zero sales, accepted at one sale, idempotent on replay, and then blocking further sales.
- Closed sub-round, finalized session, inactive asset, unpublished round, missing session, and a user with no team.
- Anonymous calls to all eight routes return 401. A body that includes `team_id` returns 422. A body that offers a price of 1 and a book value of 9999 still sells the bullion for 185.

Ruff and mypy are not installed in `Finquest_backend/venv`, and the project has no ruff or mypy configuration. No lint or type-check command was available to run.

Frontend unit tests were also run, because they already exist in the repo:

```text
cd Finquest_Frontend/frontend
npm test
```

Result: 35 passed, 1 failed. The failure is `tests/round-three.test.tsx`, "opens INVESTIGATE as one banking document without selling". The test looks for a heading named `ASSET INVESTIGATION RECORD`. The screen renders `Asset Investigation Record`. That file was already an untracked frontend test before this backend work, and this change does not modify the frontend. It was left as-is.

No browser pass was done. This change does not alter a page, route, or stylesheet.

The rollback, concurrency, and cross-team tests ran through the service against an in-memory store with the same transaction boundary the API uses (`transaction()` commits on success and restores on any exception). They were not executed against a live PostgreSQL instance in this environment. The PostgreSQL adapter was checked by reading its SQL for the transaction, advisory lock, row lock, cash increment, and ledger insert, and by checking the migration for the unique keys, RLS revoke, immutability trigger, and the 10 seeded assets. Team lookup was executed against a fake connection.

## 15. Commands to migrate, seed, run, and test

From `Finquest_backend`:

```powershell
.\venv\Scripts\python.exe -m scripts.migrate --check
.\venv\Scripts\python.exe -m scripts.migrate --apply
.\venv\Scripts\python.exe -m pytest -q
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The asset rows are inserted by the migration itself. There is no separate seed command for them. `scripts.migrate` still requires `DATABASE_URL` and `SUPABASE_URL` as described in `Finquest_backend/README.md`. This workspace was not pointed at a database, so `--apply` was not executed here.

After the migration has been applied, do not rewrite that file. `scripts.migrate` treats a checksum change of an applied migration as an error. Catalog edits after apply need a new migration.

Before this migration has been applied anywhere, the SQL seed can be regenerated from the catalog with:

```powershell
.\venv\Scripts\python.exe -m scripts._write_liquidation_migration
```

Close the sub-round, or set a target, with SQL once a target has actually been approved. The number below is only an illustration of the column, not a recommended target:

```sql
update public.round3_liquidation_catalogs
set status = 'closed', updated_at = now()
where scenario_key = 'round-3-crisis-test';

update public.round3_liquidation_catalogs
set liquidity_target = <approved target>, updated_at = now()
where scenario_key = 'round-3-crisis-test';
```

There is no admin HTTP route for those two updates yet.

## 16. Files created and modified

Created:

- `Finquest_backend/app/round3/liquidation_catalog.py`
- `Finquest_backend/app/round3/liquidation_rules.py`
- `Finquest_backend/app/round3/asset_liquidation.py`
- `Finquest_backend/app/repositories/asset_liquidation.py`
- `Finquest_backend/app/schemas/asset_liquidation.py`
- `Finquest_backend/app/api/v1/asset_liquidation.py`
- `Finquest_backend/supabase/migrations/20261112000100_round3_asset_liquidation.sql`
- `Finquest_backend/tests/asset_liquidation_memory.py`
- `Finquest_backend/tests/test_asset_liquidation.py`
- `Finquest_backend/scripts/_write_liquidation_migration.py`
- `ROUND3_ASSET_LIQUIDATION_BACKEND_DOCUMENTATION.md`

Modified:

- `Finquest_backend/app/api/router.py` — mounts the new router.
- `Finquest_backend/supabase/tests/verify-schema.sql` — expects the new tables, denies participant select on the asset master, and expects the two new triggers.
- `Finquest_backend/tests/test_migrations.py` — migration count is 12 after the new file.

Round 1, Round 2, the living-vault engine, and the frontend were not modified.

## 17. Known limitations and unresolved assumptions

1. **Scoring weights are pending approval.** The API returns raw metrics and `scoring_status: "pending_approval"`. No weight, rank, or pass mark was added.

2. **The liquidity target is unset.** Organizers need to write an approved `liquidity_target` if the gap should be a number. Until then the gap is null. Opening liquidity is the crisis session's available liquidity, not a hardcoded 700 or 100.

3. **Growth is not part of the horizon metric.** The horizon multiplies the current annual net contribution by the configured year count. Compounding the authored growth rate is a pending scoring decision. The rate remains available on the investigation report and on the sale snapshot.

4. **The emergency-auction station is still live.** `archive-bond` and `dragon-note` can still be sold through the existing `sell_asset` action. Those sales share `unrestricted_cash` with this marketplace and do not count toward the three-sale cap. Whether both should be open in the same chapter is unresolved.

5. **A new scenario key does not inherit this catalog.** Assets are seeded only for `round-3-crisis-test`. Publishing a crisis scenario under another content key requires a catalog row and asset rows for that key.

6. **The sub-round is closed by SQL.** There is no admin endpoint. Reads remain available after closure; investigations, previews, sales, and completion do not.

7. **Completion freezes that team.** This keeps the completed result from changing if the team sells again. It is an implementation rule on top of the "at least one sale" requirement. A team that has not completed can still sell up to the cap, and each sale refreshes the stored evaluation.

8. **Single-sale aggregates reveal that asset's annual figures.** The evaluation response has no per-asset breakdown, but one sale makes the totals equal to that asset. Unsold assets are not included. Participant database roles cannot select the asset master or the sale snapshot table.

9. **Behavior tests did not hit a live PostgreSQL.** Rollback and concurrency were executed on the in-memory transactional store. The SQL adapter and the migration were checked statically, and the migration file loads cleanly through `scripts.migrate`. Applying it to the hosted database is still an operator step.

10. **The local frontend marketplace is not connected to these endpoints.** It still uses its own eight-asset catalogue. Book and sale amounts for those eight names match this seed. The mine-cart operational story does not match the frontend's "surplus" copy. Wiring the UI, and deciding which description wins, is outside this backend change.

11. **One pre-existing frontend unit test fails** for an all-caps heading the current screen does not render. It is unrelated to these API routes.
