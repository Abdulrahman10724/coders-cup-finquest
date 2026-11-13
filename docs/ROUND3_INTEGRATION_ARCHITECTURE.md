# Round 3 integration architecture

## Backend layout

```text
app/round3/
  asset_liquidation.py      # independent asset desk
  borrowers/                # independent borrower desk
  shared_liquidity.py       # in-memory cash book for tests
  scoring/                  # central aggregator (new)
    scoring_config.py
    asset_scoring.py
    borrower_aggregation.py
    settlement_adequacy.py
    round3_aggregation.py
    score_summary.py
app/repositories/round3_scoring.py
app/api/v1/round3_scoring.py
```

Asset and borrower engines remain independently functional. The aggregator **consumes** their authoritative results:

- Asset: `round3_asset_liquidation_evaluations` + `round3_asset_sales`
- Borrower: `round3_borrower_scores` per assigned session

## Shared liquidity

Both desks credit the same `round3_financial_states.unrestricted_cash` under advisory lock `round3-liquidity:{team_id}`.

- Asset sale proceeds credited once (idempotent sale key).
- Borrower **immediate** recovery credited once (idempotent recovery key).
- Future instalments are ledger memos only — never current cash.
- Execution order (assets→borrowers or borrowers→assets) yields the same final cash.

## API flow

Participant (JWT → team from membership):

| Method | Path |
|--------|------|
| GET | `/api/v1/round-3/score-summary` |
| GET | `/api/v1/round-3/score-breakdown` |

Organizer (`private.organizer_roles`):

| Method | Path |
|--------|------|
| GET | `/api/v1/admin/round-3/score-summaries` |
| GET/PUT | `/api/v1/admin/round-3/scoring-config` |
| PUT | `/api/v1/admin/round-3/placeholder-points` |
| POST | `/api/v1/admin/round-3/recalculate-scores` |

Teams cannot submit points, thresholds, or other teams' data. Scores are calculated server-side on read/recalculate and upserted into `round3_team_scores`.

## Database

Migration: `20261113000100_round3_unified_scoring.sql`

- `round3_scoring_config`
- `round3_team_scores`
- `competition_round_scores`

RLS enabled; authenticated has **no** write grants. Triggers reject authenticated-role writes.

## Frontend data flow

1. `round3ScoringApi.summary()` → `GET /round-3/score-summary`
2. `useRound3Score` feeds `Round3TopNav` (**Overall Points**) and `Round3ScoreOverview`
3. `useRound3Desk` also loads competition summary beside liquidity/inbox
4. Existing borrower messaging and asset catalog APIs unchanged
5. Competition shell topbar shows overall points on dashboard/team/submissions

Auth remains Supabase bearer → backend resolves `team_id`.
