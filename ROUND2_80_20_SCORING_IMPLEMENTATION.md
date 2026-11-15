# Round 2 80/20 Scoring Implementation

## Status

Implemented on 2026-11-15 against the published Round 2 Credit Council scenario. The change is backend-only. No frontend, borrower data, private compliance truth, financial formula, treasury validation, Round 1 gameplay, or Round 3 baseline logic was changed.

Official scoring version: `round2-80-20-v1`.

## Files changed

| File | Change |
|---|---|
| `Finquest_backend/app/services/evaluator.py` | Replaced the 40/40/20 evaluator with the approved 80/20/negative-marking formula using `Decimal`. |
| `Finquest_backend/app/repositories/finance.py` | Persists the scoring version and full breakdown; makes score-write failure visible, savepoint-safe, idempotently retryable, and recoverable during finalization replay. |
| `Finquest_backend/scripts/round2_fairness_matrix.py` | Records the new penalty/version fields and explicitly tests score persistence failure/retry. |
| `Finquest_backend/tests/test_round2_scoring.py` | Adds focused financial, compliance, penalty, treasury-removal, clamp, and rounding tests. |
| `Finquest_backend/tests/test_finance_repository.py` | Adds score upsert, ruleset metadata, explicit failure, and retry tests. |
| `Finquest_backend/tests/test_admin.py` | Updates the Round 2 evaluator assertion to the official matrix. |

## Previous and new models

Previous model:

- Compliance: 40
- Financial return: 40
- Treasury discipline: 20
- A separate speed bonus could also be added by the evaluator.

New model:

- Financial return: maximum 80
- Compliance classification: maximum 20
- Restricted funding: minus 10 per funded prohibited borrower
- Treasury discipline: 0 points
- Speed bonus: 0 points
- Final score: clamped to 0–100

Legacy response keys (`return_points`, `compliance_points`, `discipline_points`, `base_score`, `speed_bonus`, and `total_with_time_bonus`) remain present so existing admin/report consumers do not break. Under the new version, `discipline_points` and `speed_bonus` are always zero.

## Authoritative formula

The financial engine remains unchanged. Its per-loan `expected_net_profit` values are summed by the existing portfolio evaluator.

```text
financial_points = clamp(
  portfolio_expected_net_profit / 40 * 80,
  0,
  80
)

compliance_points =
  correct_classifications / published_borrower_count * 20

restricted_funding_penalty =
  funded_prohibited_borrower_count * 10

final_score = clamp(
  financial_points + compliance_points - restricted_funding_penalty,
  0,
  100
)
```

Calculations use `Decimal`. The combined score and persisted component display values use `ROUND_HALF_UP` to two decimal places. Financial points are based once on total portfolio profit; ECL is not deducted a second time.

## Compliance and restricted funding

Classification correctness and prohibited funding remain separate:

- Classification credit comes from `assessment_correct` against server-only organizer truth.
- `Needs Investigation` does not match a definitive Eligible/Restricted truth value.
- The negative marking comes from `prohibited_financing_violations`, which the existing server evaluator derives from private truth **and positive allocation**.
- A wrong label with zero allocation loses classification credit but receives no funding penalty.
- A correct Restricted label does not avoid the penalty when the restricted borrower receives money.
- The penalty is once per borrower, independent of the allocated amount.

## Treasury scoring removal

The 35%–92% utilization bands no longer award points. Tests confirm that otherwise identical 140 G and 360 G portfolios receive the same score. Existing 400 G total cap, requested-amount caps, integer allocation rule, remaining treasury, contract lines, exposures, and Round 3 financial baseline are unchanged.

## Versioning and persistence

New Credit Council finalizations store the following in `private.round2_contract_evaluations.scoring_evaluation`:

- `scoring_version: round2-80-20-v1`
- `final_score`
- complete `score_breakdown`
- existing content policy version and ranking metadata

`public.scores` and `public.competition_round_scores` continue to use idempotent upserts. The leaderboard note now identifies `round2-80-20-v1`.

Score writes execute inside a nested transaction/savepoint. A score-store failure therefore does not poison the surrounding contract transaction. The failure is logged and the finalization response returns `score_persistence_status: pending_retry` instead of silently reporting a fully saved score. Repeating finalization with the same idempotency key retries scoring only when the stored private evaluation explicitly carries the current scoring version. Historical contracts with an absent/different scoring version are not recalculated by this recovery path.

No database migration was needed.

## Automated test results

### Focused scoring and persistence

```text
python -m pytest tests/test_round2_scoring.py tests/test_finance_repository.py \
  tests/test_admin.py::test_round2_evaluation_produces_clean_numeric_points_without_currency_suffix \
  -q --basetemp .pytest-tmp-round2-8020-focused -p no:cacheprovider
```

Result: **35 passed**.

### Relevant Round 2/admin regression set

```text
python -m pytest tests/test_round2_credit_council.py tests/test_finance_api.py \
  tests/test_finance_repository.py tests/test_round2_scoring.py tests/test_admin.py \
  -q --basetemp .pytest-tmp-round2-8020-regression -p no:cacheprovider
```

Result: **74 passed, 1 failed**. The failure is the pre-existing unrelated `test_team_registration_requires_one_captain_and_safe_login_id`; the current `TeamCreate` model does not raise the expected validation error. It is outside this scoring-only change.

### Complete backend suite

```text
python -m pytest -q --basetemp .pytest-tmp-round2-8020-full -p no:cacheprovider
```

Result: **254 passed, 5 skipped, 3 failed**. The three failures are unrelated to this implementation:

1. Admin team captain/login validation expectation.
2. Authentication retryable-upstream error expected as 503 but currently returned as 401.
3. Migration-count test expects 18 files while the repository contains 19.

`compileall` completed successfully and `git diff --check` found no patch errors (only an existing Windows LF/CRLF warning for the fairness runner).

## Fairness simulation: before and after

Runner: `Finquest_backend/scripts/round2_fairness_matrix.py`  
Seed: `20261115`  
Cases: 20 portfolio cases, borrower probes, compliance probes, 70 simulated teams, and persistence probes.

| 70-team metric | Old 40/40/20 | New 80/20/−10 |
|---|---:|---:|
| Lowest | 18.95 | 0.00 |
| Highest | 68.50 | 46.29 |
| Average | 45.91 | 13.18 |
| Median | 44.09 | 15.71 |
| Exact tie-value groups | 3 | 2 |
| Teams participating in ties | 6 | 41 |
| 90–100 | 0 | 0 |
| 70–<90 | 0 | 0 |
| 50–<70 | 25 | 0 |
| <50 | 45 | 70 |

The new simulation tie groups are score 20.00 (17 teams) and score 0.00 (24 teams). This random fixture frequently generates negative-profit and/or prohibited portfolios, so its absolute distribution is not a prediction of trained-team performance.

Selected deterministic cases:

| Case | Profit | Violations | New score |
|---|---:|---:|---:|
| T01 all reject, all classifications correct | 0.00 | 0 | 20.00 |
| T04/T09/T19 profit maximum found | 47.54 | 2 | 80.00 |
| T16 368 G | 44.28 | 2 | 80.00 |
| T18 369 G | 44.38 | 2 | 80.00 |
| T20 strongest tested compliant portfolio | 32.72 | 0 | **85.44** |

The old treasury cliffs are gone: 139 G versus 140 G and 368 G versus 369 G no longer receive an independent utilization jump.

## Remaining fairness concerns (reported, not changed)

1. **Distribution compression at zero and 20:** Negative profit clamps financial points to zero. Perfect classifications then produce exactly 20, while prohibited-funding penalties can clamp many weak portfolios to zero. This produced 41 teams in two tie groups in the fixed-seed simulation.
2. **40 G cap creates high-profit ties:** Profits above 40 G all receive 80 financial points. T04, T09, T16, T18, and T19 therefore tie on their financial component despite profits from 44.28 G to 47.54 G. This is required by the approved fixed target.
3. **Zero allocation:** A perfect-classification zero-loan team scores 20. It does not beat a positive-profit, violation-free, equally classified portfolio (for example T03 scores 21.40), so no incorrect zero-allocation exploit was demonstrated. It can beat low-profit prohibited portfolios because those correctly receive negative marking.
4. **Financial eligibility:** No separate eligibility penalty exists by specification. In the tested probes, ineligible choices generally lowered expected profit through PD/ECL and did not demonstrate a disproportionate reward. T10 contains one ineligible loan but scores only 12.00 after its 12 financial points and two prohibited-funding penalties.
5. **High-rate/long-tenure convergence remains:** The unchanged financial engine still makes 20%/9m the profit optimum found for every borrower. This is an existing scenario-calibration issue, not part of the approved scoring change.

No unapproved scoring adjustment was made in response to these findings.
