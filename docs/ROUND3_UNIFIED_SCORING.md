# Round 3 unified scoring

Provisional, **unapproved** defaults. Organizers can change weights and thresholds in `round3_scoring_config` without editing scoring engines.

## Overall competition points

```text
Overall = Round 1 points + Round 2 points + Round 3 score
```

- Round 1 and Round 2 are **placeholders** in `competition_round_scores` (`is_placeholder = true`) until those systems are wired.
- Round 3 is out of **100**, not 200.
- Missing placeholders count as 0 and remain clearly marked.
- Negative borrower narrative endings never make overall points negative.

## Round 3 combination (50 / 50)

```text
Round 3 = (asset_score × 0.50) + (borrower_aggregate × 0.50)
```

Weights must sum to 1.00. If either sub-round is incomplete, `round3_score` is **null**. Provisional component scores may still be shown.

## Asset Liquidation — 100 points (provisional)

Consumes `EvaluationMetrics` and sale snapshots. Does not re-run sale business logic.

| Component | Weight |
|---|---:|
| Immediate liquidity generated | 25 |
| Book-value loss management | 15 |
| Future net contribution preserved | 25 |
| Maintenance savings (cost-centres only) | 10 |
| Operational importance preserved | 15 |
| Liquidity target achievement | 10 |
| **Total** | **100** |

Rules:

- Higher cash is not automatically better; target progress is capped.
- Positive annual net contribution sacrificed is penalized once.
- Negative net contribution disposed is rewarded once (income − maintenance already embedded).
- Maintenance points only credit **cost-centre** assets (near-zero income) to avoid double-counting.
- Growth sacrifice applies once inside the future-net component when growth ≥ threshold and net contribution was positive.
- Gross proceeds are not treated as pure profit; book loss is a separate banded component.

### Worked example — cost-centre sale

Sell Golden Astrolabe: proceeds 320 G, book loss 60 G, income 0, maintenance 12, net −12, impact 1. Target met.

Expect a **strong** score (typically ≥ 70 under provisional bands): liquidity and target marks are high, book loss is moderate, future-net rewards disposing a cost centre, maintenance credits the 12 G cost-centre save, operational impact is low.

### Worked example — profitable critical sale

Sell a high-income, high-impact, high-growth asset. Expect a **weaker** score than a cost-centre disposal: future-net and growth penalties plus operational impact reduce marks even if cash raised is large.

## Borrower Recovery — preserve 50 / 30 / 20

Individual scores still come from `score_session` in `app/round3/borrowers/engine.py`:

```text
final = recovery×0.50 + deal_quality×0.30 + negotiation×0.20
```

Settlement adequacy (configurable) replaces the old fixed `sensible_compromise` band inside deal quality (still max 15 points).

### Scenario A — 10 G vs 90 G capacity

Unnecessarily low settlement → weak/poor adequacy + weak financial recovery.

### Scenario B — 10 G vs 10 G capacity

Realistic low settlement → strong adequacy; not unfairly penalized.

Narrative endings do **not** set the score.

### Aggregation

```text
borrower_aggregate = average(individual final scores of assigned borrowers)
```

- If any assigned borrower lacks a finalized score → sub-round **incomplete** (no silent zeros).
- If an organizer assigns fewer than six borrowers, the assigned set is the expected set.

## Negative marking

Deductions live inside the 0–100 component framework. No random penalties. No double-counting of the same cash consequence. Floor 0, ceiling 100 per sub-round.

## Persistence

- `round3_team_scores` — component scores, weighted contributions, completion, config version.
- `competition_round_scores` — Round 1/2 placeholders (and later real prior-round points).
- `round3_scoring_config` — active weights/thresholds version.
