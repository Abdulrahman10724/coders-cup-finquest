# Round 2 Evaluation Editing Guide

## Configuration versus code

Editable values live in `competition-content/round-2/scenarios/credit-council-v2.json` under `public.financial_rules` and `public.scoring_policy`. Formulas live in `Finquest_backend/app/round_two/financial_engine.py`; compliance/ranking logic lives in `Finquest_backend/app/round_two/compliance.py`.

| Rule | Configuration field |
|---|---|
| Treasury | `financial_rules.treasury_galleons` |
| Affordability limit | `maximum_payment_burden_percent` |
| PD by credit score | `pd_bands[]` |
| Burden PD adjustments | `pd_adjustments[]` |
| Adjusted PD ceiling | `maximum_adjusted_pd_percent` |
| LGD by LTV | `lgd_bands[]` |
| No-collateral LGD | `no_collateral_lgd_percent` |
| Interest min/max/step | `allowed_interest_percent` |
| Durations | `allowed_durations_months` |
| Processing cost | `processing_cost_percent` |
| Timer | `round_duration_seconds` |
| Ranking order | `scoring_policy.ranking_order[]` |

## Formula contract

The `r2-financial-v1` ruleset and `r2-flat-interest-v1` calculation implementation use exact `Decimal` values:

```text
FCF = income - expenses - existing monthly debt
maximum payment = FCF * burden limit / 100
flat interest = principal * annual rate / 100 * months / 12
total repayment = principal + flat interest
monthly instalment = total repayment / months
payment burden % = monthly instalment / FCF * 100
ECL = principal * adjusted PD / 100 * LGD / 100
expected interest = total interest * (1 - adjusted PD / 100)
processing cost = principal * processing cost % / 100
expected net profit = expected interest - ECL - processing cost
```

Threshold comparisons use unrounded intermediates. Returned display values use the configured two decimal places and `ROUND_HALF_UP`. If FCF is non-positive, burden is not displayed and the loan is financially ineligible. No collateral uses the configured fallback LGD and never divides by zero.

## Changing a ruleset safely

1. Create a new scenario content version; never mutate an already-used version in place.
2. Increment `public.financial_rules.calculation_version` and `public.ruleset_version`.
3. Change bands so they cover all intended input values without gaps or unintended overlaps.
4. Update formula code only when the formula itself changes. Add a new explicit formula/ruleset branch instead of changing the meaning of `r2-flat-interest-v1`.
5. Add boundary tests for every new band, threshold, rate step, duration, zero/negative inputs, and rounding behavior.
6. Run dry-run, focused finance tests, and the full backend suite.

```powershell
cd C:\Users\User\Desktop\coders-cup-finquest\Finquest_backend
.\.venv\Scripts\python.exe -m scripts.content --dry-run
.\.venv\Scripts\python.exe -m pytest tests\test_round2_credit_council.py tests\test_content.py -q
.\.venv\Scripts\python.exe -m pytest -q
```

## Compliance and ranking

The participant chooses an assessment from the published policy. The server compares it with `private.organizer_truth` only during finalization. Private truth is never a participant API field.

`financial_ranking_key()` currently produces a deterministic tuple: compliance violations, negative expected net profit, total ECL, and negative remaining treasury. The stored scoring record also flags that compliance precedence requires organizer approval. To change tie-break rules, create a new `scoring_policy.version`, update the documented tuple implementation and tests together, and keep raw compliance and financial outputs separate.

Old submissions do not recalculate. Each immutable contract stores its content version, ruleset version, participant decisions, authoritative borrower calculations, portfolio evaluation, private compliance/scoring record, and Round 3 baseline.

