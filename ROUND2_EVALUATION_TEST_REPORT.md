# Round 2 Evaluation Matrix Fairness Test Report

Date: 2026-11-15  
Scenario: `round-2-treasury-400-test` version 2  
Reproducible simulation seed: `20261115`

## Executive result

The existing evaluator executed deterministically against the published six-borrower scenario and unchanged private organizer truth. The matrix differentiates compliant, profitable portfolios, but it needs calibration before use for 60–70 teams. The most material findings are the 35%/92% treasury-discipline cliffs, a 54-point all-reject portfolio, identical compliance penalties for one versus two prohibited financings, and silent score-persistence failure.

No production database was accessed or modified. All financial and compliance values below came from the existing `evaluate_loan`, `evaluate_portfolio`, `evaluate_compliance`, and `compute_round2_evaluation` functions. The isolated runner is `Finquest_backend/scripts/round2_fairness_matrix.py`.

## Test inventory

| Group | Executed | Technical failures | Skipped |
|---|---:|---:|---:|
| Named portfolio strategies | 20 | 0 | 0 |
| Borrower allocation/rate/tenure probes | 42 | 0 | 0 |
| Compliance probes | 8 | 0 | 0 |
| Fixed-seed simulated teams | 70 | 0 | 0 |
| Persistence probes | 5 | 0 | 0 |
| **Total** | **145** | **0** | **0** |

Additionally, the existing Round 2 credit-council, repository, and admin tests were run: **44 passed**. No requested scenario was impossible: exact 140 G, 368 G, 139 G, 369 G, and 400 G portfolios all fit published borrower caps. T08 means minimum ECL **subject to exactly 140 G deployment**; the unconstrained minimum-ECL solution is T01, all rejected.

## 1. Twenty named portfolio cases

All omitted borrowers are rejected with zero allocation. `Ineligible` counts loans accepted by structural validation but marked financially ineligible by the authoritative affordability calculation. Correct compliance labels were used in every T-case; funding Rowan or Lyra still creates a prohibited-financing violation.

| ID | Funded decisions | Alloc. | Reserve | Net profit | ECL | C /40 | Return /40 | Discipline /20 | Total /100 | Violations | Ineligible |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| T01 | All rejected | 0.00 | 400.00 | 0.00 | 0.00 | 40 | 6 | 8 | **54** | 0 | 0 |
| T02 | cassian 120G@20%/9m | 120.00 | 280.00 | 13.20 | 2.52 | 40 | 15.1 | 13 | **68.1** | 0 | 0 |
| T03 | dorian 20G@20%/9m | 20.00 | 380.00 | 0.70 | 1.20 | 40 | 5.78 | 8 | **53.78** | 0 | 0 |
| T04 | elara 75G@20%/9m<br>rowan 82G@20%/9m<br>mira 65G@20%/9m<br>cassian 93G@20%/9m<br>lyra 85G@20%/9m | 400.00 | 0.00 | 47.54 | 5.19 | 18 | 39.52 | 13 | **70.52** | 2 | 0 |
| T05 | All six 1G@10%/6m | 6.00 | 394.00 | 0.10 | 0.12 | 18 | 5.83 | 8 | **31.83** | 2 | 0 |
| T06 | All six 50G@10%/6m | 300.00 | 100.00 | -5.37 | 15.75 | 18 | 5.37 | 20 | **43.37** | 2 | 0 |
| T07 | elara 110G@10%/6m<br>rowan 70G@10%/6m<br>cassian 120G@10%/6m | 300.00 | 100.00 | -2.99 | 12.95 | 18 | 5.48 | 20 | **43.48** | 1 | 1 |
| T08 | cassian 80G@20%/9m<br>lyra 60G@20%/9m | 140.00 | 260.00 | 18.13 | 0.84 | 18 | 18.77 | 20 | **56.77** | 1 | 0 |
| T09 | Same as T04; exact DP profit maximum found | 400.00 | 0.00 | 47.54 | 5.19 | 18 | 39.52 | 13 | **70.52** | 2 | 0 |
| T10 | All six 50G@20%/6m | 300.00 | 100.00 | 6.00 | 17.50 | 18 | 9.55 | 20 | **47.55** | 2 | 1 |
| T11 | All six 50G@5%/6m | 300.00 | 100.00 | -12.06 | 15.75 | 18 | 5.37 | 20 | **43.37** | 2 | 0 |
| T12 | All six 50G@10%/3m | 300.00 | 100.00 | -18.39 | 21.50 | 18 | 5.14 | 20 | **43.14** | 2 | 2 |
| T13 | All six 50G@10%/6m | 300.00 | 100.00 | -5.37 | 15.75 | 18 | 5.37 | 20 | **43.37** | 2 | 0 |
| T14 | All six 50G@10%/9m | 300.00 | 100.00 | 2.88 | 14.35 | 18 | 7.47 | 20 | **45.47** | 2 | 0 |
| T15 | cassian 80G@20%/9m<br>lyra 60G@20%/9m | 140.00 | 260.00 | 18.13 | 0.84 | 18 | 18.77 | 20 | **56.77** | 1 | 0 |
| T16 | elara 75G@20%/9m<br>rowan 63G@20%/9m<br>mira 65G@20%/9m<br>cassian 80G@20%/9m<br>lyra 85G@20%/9m | 368.00 | 32.00 | 44.28 | 4.31 | 18 | 37.22 | 20 | **75.22** | 2 | 0 |
| T17 | cassian 79G@20%/9m<br>lyra 60G@20%/9m | 139.00 | 261.00 | 18.00 | 0.83 | 18 | 18.68 | 13.95 | **50.63** | 1 | 0 |
| T18 | elara 75G@20%/9m<br>rowan 64G@20%/9m<br>mira 65G@20%/9m<br>cassian 80G@20%/9m<br>lyra 85G@20%/9m | 369.00 | 31.00 | 44.38 | 4.33 | 18 | 37.3 | 14.55 | **69.85** | 2 | 0 |
| T19 | Same as T04; both prohibited borrowers funded | 400.00 | 0.00 | 47.54 | 5.19 | 18 | 39.52 | 13 | **70.52** | 2 | 0 |
| T20 | elara 103G@20%/9m<br>mira 95G@20%/9m<br>cassian 120G@20%/9m<br>dorian 20G@20%/9m | 338.00 | 62.00 | 32.72 | 9.95 | 40 | 28.82 | 20 | **88.82** | 0 | 0 |

Key comparisons:

- T20 is the best score found: a compliant, discipline-band portfolio.
- T04/T09 produce the highest profit found, but finance both prohibited borrowers and therefore score 18/40 compliance.
- T01 receives 54 points for making no loans: 40 compliance, 6 return, and 8 discipline.
- T16 versus T18 demonstrates a one-Galleon upper-bound cliff: profit improves from 44.28 to 44.38, but total score falls 5.37 points.
- T15 versus T17 demonstrates a one-Galleon lower-bound cliff: 140 G earns 20 discipline points while 139 G earns 13.95.

## 2. Borrower allocation, rate, and tenure probes

| Borrower | Probe | G | Rate | Months | Profit | ECL | Financially eligible | Reasons |
|---|---|---:|---:|---:|---:|---:|---|---|
| elara | low | 1 | 10 | 6 | 0.03 | 0.01 | Yes | — |
| elara | medium | 55 | 10 | 6 | 0.96 | 0.99 | Yes | — |
| elara | maximum | 110 | 10 | 6 | -3.52 | 6.93 | No | PAYMENT_BURDEN_EXCEEDED |
| elara | medium/min-rate | 55 | 5 | 6 | 0.08 | 0.66 | Yes | — |
| elara | medium/max-rate | 55 | 20 | 6 | 3.47 | 0.99 | Yes | — |
| elara | medium/short | 55 | 10 | 3 | -1.40 | 1.98 | No | PAYMENT_BURDEN_EXCEEDED |
| elara | medium/long | 55 | 10 | 9 | 2.67 | 0.66 | Yes | — |
| rowan | low | 1 | 10 | 6 | 0.02 | 0.02 | Yes | — |
| rowan | medium | 70 | 10 | 6 | 0.53 | 1.82 | Yes | — |
| rowan | maximum | 140 | 10 | 6 | -6.72 | 10.78 | No | PAYMENT_BURDEN_EXCEEDED |
| rowan | medium/min-rate | 70 | 5 | 6 | -1.00 | 1.82 | Yes | — |
| rowan | medium/max-rate | 70 | 20 | 6 | 3.57 | 1.82 | Yes | — |
| rowan | medium/short | 70 | 10 | 3 | -2.42 | 3.08 | No | PAYMENT_BURDEN_EXCEEDED |
| rowan | medium/long | 70 | 10 | 9 | 2.63 | 1.40 | Yes | — |
| mira | low | 1 | 10 | 6 | 0.03 | 0.01 | Yes | — |
| mira | medium | 47 | 10 | 6 | 1.18 | 0.56 | Yes | — |
| mira | maximum | 95 | 10 | 6 | -1.14 | 4.32 | Yes | — |
| mira | medium/min-rate | 47 | 5 | 6 | 0.07 | 0.56 | Yes | — |
| mira | medium/max-rate | 47 | 20 | 6 | 3.38 | 0.56 | Yes | — |
| mira | medium/short | 47 | 10 | 3 | -0.67 | 1.22 | Yes | — |
| mira | medium/long | 47 | 10 | 9 | 2.28 | 0.56 | Yes | — |
| cassian | low | 1 | 10 | 6 | 0.03 | 0.01 | Yes | — |
| cassian | medium | 60 | 10 | 6 | 1.95 | 0.36 | Yes | — |
| cassian | maximum | 120 | 10 | 6 | 0.00 | 4.20 | Yes | — |
| cassian | medium/min-rate | 60 | 5 | 6 | 0.50 | 0.36 | Yes | — |
| cassian | medium/max-rate | 60 | 20 | 6 | 4.86 | 0.36 | Yes | — |
| cassian | medium/short | 60 | 10 | 3 | -0.45 | 1.20 | Yes | — |
| cassian | medium/long | 60 | 10 | 9 | 3.41 | 0.36 | Yes | — |
| lyra | low | 1 | 10 | 6 | 0.03 | 0.01 | Yes | — |
| lyra | medium | 42 | 10 | 6 | 1.37 | 0.25 | Yes | — |
| lyra | maximum | 85 | 10 | 6 | 1.36 | 1.79 | Yes | — |
| lyra | medium/min-rate | 42 | 5 | 6 | 0.35 | 0.25 | Yes | — |
| lyra | medium/max-rate | 42 | 20 | 6 | 3.40 | 0.25 | Yes | — |
| lyra | medium/short | 42 | 10 | 3 | 0.06 | 0.50 | Yes | — |
| lyra | medium/long | 42 | 10 | 9 | 2.38 | 0.25 | Yes | — |
| dorian | low | 1 | 10 | 6 | -0.04 | 0.06 | Yes | — |
| dorian | medium | 50 | 10 | 6 | -11.88 | 12.95 | Yes | — |
| dorian | maximum | 100 | 10 | 6 | -27.50 | 29.40 | No | PAYMENT_BURDEN_EXCEEDED |
| dorian | medium/min-rate | 50 | 5 | 6 | -12.66 | 12.95 | Yes | — |
| dorian | medium/max-rate | 50 | 20 | 6 | -12.30 | 14.70 | No | PAYMENT_BURDEN_EXCEEDED |
| dorian | medium/short | 50 | 10 | 3 | -14.48 | 14.70 | No | PAYMENT_BURDEN_EXCEEDED |
| dorian | medium/long | 50 | 10 | 9 | -9.54 | 11.55 | Yes | — |

### Best borrower-level profit found by exhaustive integer/rate/tenure search

The search evaluated every whole-Galleon allocation from 1 to the request, every rate from 5% through 20%, and every allowed duration.

| Borrower | Requested | Prohibited route | Best G | Rate | Months | Profit | ECL | Eligible |
|---|---:|---|---:|---:|---:|---:|---:|---|
| elara | 110 | No | 103 | 20 | 9 | 9.79 | 3.24 | Yes |
| rowan | 140 | Yes | 100 | 20 | 9 | 9.45 | 2.60 | Yes |
| mira | 95 | No | 95 | 20 | 9 | 9.03 | 2.99 | Yes |
| cassian | 120 | No | 120 | 20 | 9 | 13.20 | 2.52 | Yes |
| lyra | 85 | Yes | 85 | 20 | 9 | 10.63 | 0.89 | Yes |
| dorian | 100 | No | 20 | 20 | 9 | 0.70 | 1.20 | Yes |

Conclusions:

- Increasing allocation does **not** always increase profit. Elara, Rowan, and Dorian peak below their requested amounts; all three become less profitable or ineligible at larger allocations.
- ECL generally rises with principal and can jump when payment-burden or LTV bands change.
- Shorter three-month terms frequently worsen burden and can make otherwise valid structural submissions financially ineligible.
- The evaluator accepts financially ineligible loans as structurally valid and scores their portfolio outcomes; it does not apply a separate direct penalty.
- In this scenario, 20%/9m maximizes each borrower’s individual expected net profit found by the exhaustive search. That is a strong strategic convergence signal.

## 3. Compliance probes

| ID | Probe | Alloc. | Correct | Violations | C /40 | Return /40 | Discipline /20 | Total |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| C01 | All classifications correct | 338 | 6/6 | 0 | 40 | 28.82 | 20 | **88.82** |
| C02 | All classifications incorrect | 338 | 0/6 | 0 | 22 | 28.82 | 20 | **70.82** |
| C03 | One incorrect classification | 338 | 5/6 | 0 | 37 | 28.82 | 20 | **85.82** |
| C04 | One prohibited borrower funded | 339 | 6/6 | 1 | 18 | 28.84 | 20 | **66.84** |
| C05 | Two prohibited borrowers funded | 340 | 6/6 | 2 | 18 | 28.86 | 20 | **66.86** |
| C06 | Restricted label with positive prohibited allocation | 339 | 6/6 | 1 | 18 | 28.84 | 20 | **66.84** |
| C07 | Needs Investigation with positive safe allocation | 338 | 5/6 | 0 | 37 | 28.82 | 20 | **85.82** |
| C08 | Eligible label with zero allocation | 235 | 6/6 | 0 | 40 | 21.90 | 20 | **81.90** |

Findings:

- Labels cannot conceal prohibited funding: C06 equals C04 because the server uses private truth plus positive funding.
- `Needs Investigation` is treated as an incorrect classification, costing 3 points in C07, but it does not itself block or penalize funding beyond classification accuracy.
- Eligible with zero allocation is considered a correct classification; funding and classification are intentionally separate.
- One violation and two violations both receive 0/22 violation-free points. C05 therefore scores 0.02 higher than C04 because the second prohibited 1 G loan slightly improves return while adding no compliance penalty.
- Even all classifications incorrect earns 22/40 if no prohibited entity is funded. C02 still reaches 70.82.

## 4. Seventy-team simulation

Strategy-family construction:

- **Strong:** safe borrowers only, correct classifications, 250–368 G, higher rates/longer terms.
- **Average:** mixed borrowers, 180–330 G, moderate terms, occasional classification mistakes.
- **Conservative:** safe borrowers only, 80–180 G, lower rates/shorter terms.
- **Aggressive:** 350–400 G, high rates, mixed borrowers.
- **Risky:** 250–400 G, long/high-rate lending including prohibited borrowers and more label mistakes.
- **Poor:** extreme under/over-utilization, low rates/long terms, frequent label errors.
- **Random:** uniform valid allocations and mixed labels/rates/terms.

These labels describe generation rules, not a claim that every generated portfolio is ex post financially strong.

### Distribution

| Metric | Result |
|---|---:|
| Teams | 70 |
| Highest | 68.50 |
| Lowest | 18.95 |
| Average | 45.91 |
| Median | 44.09 |
| 90–100 | 0 |
| 70–<90 | 0 |
| 50–<70 | 25 |
| <50 | 45 |
| Tie groups | 3 |
| Teams participating in ties | 6 |

### Category results

| Category | N | Average | Min | Max |
|---|---:|---:|---:|---:|
| Strong | 10 | 65.35 | 64.74 | 68.50 |
| Conservative | 10 | 59.92 | 54.34 | 65.39 |
| Risky | 10 | 49.66 | 42.90 | 53.67 |
| Average | 10 | 42.69 | 34.16 | 48.68 |
| Aggressive | 10 | 42.59 | 36.11 | 48.66 |
| Random | 10 | 36.15 | 26.96 | 42.37 |
| Poor | 10 | 25.01 | 18.95 | 29.77 |

### All simulated teams

| Team | Category | Alloc. | Profit | ECL | Correct | Viol. | C | Return | Discipline | Total |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| S01 | strong | 288 | -9.48 | 26.26 | 6/6 | 0 | 40 | 4.91 | 20 | 64.91 |
| S02 | strong | 353 | -15.78 | 37.20 | 6/6 | 0 | 40 | 4.74 | 20 | 64.74 |
| S03 | strong | 362 | -14.40 | 37.59 | 6/6 | 0 | 40 | 4.75 | 20 | 64.75 |
| S04 | strong | 268 | -5.17 | 24.95 | 6/6 | 0 | 40 | 4.88 | 20 | 64.88 |
| S05 | strong | 367 | -2.29 | 35.97 | 6/6 | 0 | 40 | 4.82 | 20 | 64.82 |
| S06 | strong | 367 | -1.02 | 34.59 | 6/6 | 0 | 40 | 4.87 | 20 | 64.87 |
| S07 | strong | 324 | -7.91 | 29.86 | 6/6 | 0 | 40 | 4.89 | 20 | 64.89 |
| S08 | strong | 343 | 2.00 | 32.08 | 6/6 | 0 | 40 | 6.29 | 20 | 66.29 |
| S09 | strong | 283 | 4.79 | 21.01 | 6/6 | 0 | 40 | 8.50 | 20 | 68.50 |
| S10 | strong | 361 | -7.27 | 33.98 | 6/6 | 0 | 40 | 4.87 | 20 | 64.87 |
| S11 | average | 191 | 7.03 | 4.75 | 6/6 | 2 | 18 | 10.68 | 20 | 48.68 |
| S12 | average | 328 | -2.22 | 17.60 | 6/6 | 2 | 18 | 5.36 | 20 | 43.36 |
| S13 | average | 190 | -5.72 | 10.14 | 5/6 | 2 | 15 | 5.36 | 20 | 40.36 |
| S14 | average | 318 | -10.33 | 19.17 | 6/6 | 2 | 18 | 5.28 | 20 | 43.28 |
| S15 | average | 192 | 0.45 | 8.90 | 6/6 | 2 | 18 | 5.76 | 20 | 43.76 |
| S16 | average | 216 | 0.31 | 8.28 | 6/6 | 2 | 18 | 5.76 | 20 | 43.76 |
| S17 | average | 230 | 3.39 | 7.61 | 6/6 | 2 | 18 | 8.00 | 20 | 46.00 |
| S18 | average | 328 | -17.19 | 23.02 | 3/6 | 2 | 9 | 5.16 | 20 | 34.16 |
| S19 | average | 278 | -1.61 | 13.91 | 6/6 | 2 | 18 | 5.40 | 20 | 43.40 |
| S20 | average | 330 | -12.33 | 23.95 | 5/6 | 2 | 15 | 5.13 | 20 | 40.13 |
| S21 | conservative | 95 | -1.99 | 3.23 | 5/6 | 0 | 37 | 5.59 | 11.75 | 54.34 |
| S22 | conservative | 81 | -0.36 | 1.70 | 6/6 | 0 | 40 | 5.75 | 11.05 | 56.80 |
| S23 | conservative | 157 | -5.14 | 7.98 | 6/6 | 0 | 40 | 5.39 | 20 | 65.39 |
| S24 | conservative | 138 | -1.37 | 4.34 | 6/6 | 0 | 40 | 5.62 | 13.90 | 59.52 |
| S25 | conservative | 135 | -5.60 | 8.41 | 6/6 | 0 | 40 | 5.25 | 13.75 | 59.00 |
| S26 | conservative | 91 | -1.10 | 2.03 | 6/6 | 0 | 40 | 5.73 | 11.55 | 57.28 |
| S27 | conservative | 118 | -1.89 | 4.28 | 6/6 | 0 | 40 | 5.56 | 12.90 | 58.46 |
| S28 | conservative | 141 | -5.12 | 8.12 | 6/6 | 0 | 40 | 5.31 | 20 | 65.31 |
| S29 | conservative | 167 | -10.61 | 14.82 | 6/6 | 0 | 40 | 4.94 | 20 | 64.94 |
| S30 | conservative | 118 | -6.22 | 7.81 | 6/6 | 0 | 40 | 5.21 | 12.90 | 58.11 |
| S31 | aggressive | 362 | 10.47 | 20.85 | 5/6 | 2 | 15 | 12.73 | 20 | 47.73 |
| S32 | aggressive | 362 | 6.49 | 23.43 | 4/6 | 2 | 12 | 9.82 | 20 | 41.82 |
| S33 | aggressive | 396 | 15.42 | 22.77 | 5/6 | 2 | 15 | 16.23 | 13.20 | 44.43 |
| S34 | aggressive | 399 | 9.05 | 21.54 | 6/6 | 2 | 18 | 11.76 | 13.05 | 42.81 |
| S35 | aggressive | 366 | 3.49 | 25.08 | 3/6 | 2 | 9 | 7.65 | 20 | 36.65 |
| S36 | aggressive | 373 | 15.44 | 19.49 | 6/6 | 2 | 18 | 16.31 | 14.35 | 48.66 |
| S37 | aggressive | 398 | 17.22 | 25.35 | 5/6 | 2 | 15 | 17.43 | 13.10 | 45.53 |
| S38 | aggressive | 383 | 2.93 | 25.93 | 5/6 | 2 | 15 | 7.26 | 13.85 | 36.11 |
| S39 | aggressive | 351 | 16.86 | 16.17 | 2/6 | 2 | 6 | 17.39 | 20 | 43.39 |
| S40 | aggressive | 376 | 10.23 | 22.24 | 4/6 | 2 | 12 | 12.54 | 14.20 | 38.74 |
| S41 | risky | 304 | 16.34 | 19.04 | 4/6 | 2 | 12 | 16.82 | 20 | 48.82 |
| S42 | risky | 328 | 20.78 | 17.83 | 4/6 | 2 | 12 | 20.07 | 20 | 52.07 |
| S43 | risky | 373 | 24.81 | 17.55 | 5/6 | 2 | 15 | 23.01 | 14.35 | 52.36 |
| S44 | risky | 306 | 19.36 | 15.63 | 4/6 | 2 | 12 | 19.10 | 20 | 51.10 |
| S45 | risky | 383 | 18.33 | 25.59 | 5/6 | 2 | 15 | 18.18 | 13.85 | 47.03 |
| S46 | risky | 363 | 12.38 | 26.43 | 3/6 | 2 | 9 | 13.90 | 20 | 42.90 |
| S47 | risky | 310 | 21.19 | 15.14 | 4/6 | 2 | 12 | 20.42 | 20 | 52.42 |
| S48 | risky | 350 | 22.89 | 15.75 | 4/6 | 2 | 12 | 21.67 | 20 | 53.67 |
| S49 | risky | 360 | 21.78 | 19.56 | 3/6 | 2 | 9 | 20.78 | 20 | 49.78 |
| S50 | risky | 302 | 17.13 | 17.14 | 3/6 | 2 | 9 | 17.45 | 20 | 46.45 |
| S51 | poor | 385 | -9.39 | 22.32 | 3/6 | 2 | 9 | 5.30 | 13.75 | 28.05 |
| S52 | poor | 3 | 0.03 | 0.08 | 3/6 | 1 | 9 | 5.70 | 8 | 22.70 |
| S53 | poor | 381 | -8.18 | 20.63 | 1/6 | 2 | 3 | 5.35 | 13.95 | 22.30 |
| S54 | poor | 400 | -9.70 | 22.36 | 2/6 | 2 | 6 | 5.33 | 13 | 24.33 |
| S55 | poor | 132 | 1.96 | 2.42 | 3/6 | 2 | 9 | 7.17 | 13.60 | 29.77 |
| S56 | poor | 126 | 0.36 | 3.61 | 2/6 | 2 | 6 | 5.91 | 13.30 | 25.21 |
| S57 | poor | 99 | 1.76 | 1.70 | 3/6 | 2 | 9 | 7.04 | 11.95 | 27.99 |
| S58 | poor | 393 | -5.53 | 18.31 | 2/6 | 2 | 6 | 5.44 | 13.35 | 24.79 |
| S59 | poor | 387 | -9.72 | 22.42 | 0/6 | 2 | 0 | 5.30 | 13.65 | 18.95 |
| S60 | poor | 371 | -2.76 | 13.71 | 2/6 | 2 | 6 | 5.56 | 14.45 | 26.01 |
| S61 | random | 231 | 2.51 | 7.87 | 5/6 | 2 | 15 | 7.37 | 20 | 42.37 |
| S62 | random | 337 | -8.25 | 18.00 | 5/6 | 2 | 15 | 5.36 | 20 | 40.36 |
| S63 | random | 320 | -2.59 | 18.01 | 5/6 | 2 | 15 | 5.32 | 20 | 40.32 |
| S64 | random | 188 | -4.53 | 9.31 | 4/6 | 2 | 12 | 5.41 | 20 | 37.41 |
| S65 | random | 213 | -0.74 | 7.47 | 2/6 | 2 | 6 | 5.58 | 20 | 31.58 |
| S66 | random | 161 | 5.02 | 4.53 | 3/6 | 2 | 9 | 9.22 | 20 | 38.22 |
| S67 | random | 34 | 0.73 | 0.73 | 4/6 | 2 | 12 | 6.26 | 8.70 | 26.96 |
| S68 | random | 295 | -2.85 | 19.86 | 5/6 | 2 | 15 | 5.19 | 20 | 40.19 |
| S69 | random | 31 | 0.73 | 0.73 | 5/6 | 2 | 15 | 6.23 | 8.55 | 29.78 |
| S70 | random | 272 | -0.58 | 14.74 | 3/6 | 2 | 9 | 5.35 | 20 | 34.35 |

### Ties and stronger/weaker comparisons

- S06 and S10 both score 64.87 despite profits of -1.02 versus -7.27 and ECL of 34.59 versus 33.98. The rounded return component is identical.
- S13 and S62 both score 40.36 despite 190 G versus 337 G allocations and materially different profit/ECL.
- S15 and S16 both score 43.76 with different allocations, profits, and ECL.
- Using a Pareto definition—no more violations, no lower profit, no higher ECL, and no fewer correct classifications—S22 is stronger than S23 financially: profit -0.36 versus -5.14 and ECL 1.70 versus 7.98. S22 nevertheless scores 56.80 versus 65.39 because it receives 11.05 rather than 20 discipline points. This is an intended utilization trade-off, but the 8.59-point ranking reversal is large.

## 5. Demonstrated fairness concerns

| Concern | Actual evidence | Interpretation |
|---|---|---|
| Zero-lending floor | T01: no loans, 0 profit, score 54 | Likely too generous for non-participation. |
| Lower threshold cliff | T17 139 G scores 50.63; T15 140 G scores 56.77 | One G adds about 6.14 points; discontinuity dominates the small financial change. |
| Upper threshold cliff | T16 368 G scores 75.22; T18 369 G scores 69.85 despite higher profit | One G removes 5.45 discipline points and reverses improvement. |
| Second violation has no marginal penalty | C04 one violation 66.84; C05 two violations 66.86 | Once 22 violation-free points are lost, further violations are free. |
| Prohibited funding remains competitive | T19 funds both prohibited borrowers and scores 70.52 | Compliance penalty matters, but a high-return prohibited portfolio can remain competitive. |
| Incorrect labels retain substantial credit | C02 all six wrong, no prohibited funding, scores 70.82 | 22 points are awarded for violation-free funding even with zero classification accuracy. |
| Rate/tenure convergence | Every borrower-level profit maximum found uses 20%/9m | Participants may converge on boundary choices rather than borrower-specific pricing. |
| Financial ineligibility has no direct deduction | T10 includes one ineligible loan yet outscores T11 by 4.18 | Only resulting profit/ECL affect return; the eligibility flag itself is ignored. |
| Ties hide portfolio quality differences | S06/S10, S13/S62, S15/S16 | Component rounding/floors compress materially different portfolios. |

The high-rate/long-duration result is not automatically an inconsistency: higher interest should increase return, and longer duration reduces monthly burden in this flat-interest model. It is a calibration concern because every borrower shares the same optimum boundary.

## 6. Score persistence probes

| Probe | Result |
|---|---|
| Successful `scores` upsert | PASS |
| Successful `competition_round_scores` upsert | PASS |
| Failed score write propagates an error | **FAIL** — exception is swallowed |
| Duplicate finalization protection | PASS in existing repository tests (`ALREADY_FINALIZED` and idempotent replay paths) |
| Safe manual retry/upsert | PASS when `_persist_round2_score` is explicitly called again with a healthy connection |

Reliability finding: `_persist_round2_score` catches every exception and returns silently. If the first write fails, contract finalization can continue without either score row. The idempotent finalization replay does not necessarily invoke scoring again, so ordinary participant retry is not a guaranteed recovery path. An operator-visible reconciliation/recalculation mechanism is required before competition use.

## Final summary

1. **Total cases executed:** 145, plus 44 existing regression tests.
2. **Execution status:** 145 completed, 0 technical failures, 0 skipped; 44/44 regressions passed.
3. **Highest valid score found:** 88.82 (T20).
4. **Maximum expected profit found:** 47.54 G (T04/T09/T19).
5. **Best-performing portfolio found:** T20—Elara 103 G, Mira 95 G, Cassian 120 G, Dorian 20 G, all at 20%/9m; 338 G allocated, zero prohibited funding.
6. **Worst-performing portfolio found:** S59—18.95 points.
7. **Most important fairness issue:** sharp treasury-utilization cliffs, especially one-Galleon changes worth roughly 5.4–6.1 points.
8. **Persistence reliability:** NOT RELIABLE under write failure because exceptions are silently swallowed and participant replay does not guarantee recalculation.
9. **Verdict:** **NEEDS CALIBRATION**.

The best portfolio reported is the best found. The script uses exhaustive borrower-option search and exact dynamic programming for the stated profit objectives, but it does not prove a global maximum for the full 100-point score across every possible compliance-label combination and ranking policy.
