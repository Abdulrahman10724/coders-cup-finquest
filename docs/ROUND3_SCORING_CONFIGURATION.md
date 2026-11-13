# Round 3 scoring configuration

## Active config row

Table: `public.round3_scoring_config`

- Exactly one active row (`is_active = true`), seeded as `config_key = 'default'`, `version = 'provisional-v1'`.
- Python fallback: `DEFAULT_SCORING_CONFIG` in `app/round3/scoring/scoring_config.py` if no active row.

### Organizer API

```http
GET  /api/v1/admin/round-3/scoring-config
PUT  /api/v1/admin/round-3/scoring-config
```

Body fields (all optional on PUT; omitted fields keep current values):

- `version`
- `asset_weights` — six components must sum to **100**
- `asset_thresholds` — band numbers for liquidity, book loss, growth, etc.
- `borrower_adequacy_thresholds` — capacity/benchmark ratio bands
- `round3_weights` — `asset_liquidation` + `borrower_recovery` must sum to **1.00**
- `notes`

Database check constraints also enforce Round 3 weight sum = 1.00.

## Placeholder Round 1 / Round 2 points

```http
PUT /api/v1/admin/round-3/placeholder-points
{
  "team_id": "<uuid>",
  "round_number": 1,
  "points": "150.0000",
  "is_placeholder": true,
  "source": "organizer_placeholder",
  "notes": optional
}
```

Rules:

- Only rounds 1 and 2 are managed here.
- Placeholder updates **never** overwrite Round 3 component scores.
- When real Round 1/2 scoring exists, set `is_placeholder = false` and `source` to the real system name (same table, same unique `(team_id, round_number)`).

## Recalculation

```http
POST /api/v1/admin/round-3/recalculate-scores
{ "team_id": "<uuid>" }   # or omit team_id to refresh all active teams
```

Recomputes from authoritative asset evaluations and stored borrower scores, then upserts `round3_team_scores`. Finalization is idempotent; `finalized_at` is retained once Round 3 is complete.

## Scoring versions

Every persisted team score stores `scoring_config_version`. Changing the active config affects later recalculations; already-closed individual borrower scores keep the values stored at close time unless an organizer explicitly recalculates (borrower individual rows are not rewritten by the aggregator).
