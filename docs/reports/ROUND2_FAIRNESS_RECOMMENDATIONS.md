# Round 2 Fairness Recommendations

Evidence source: `ROUND2_EVALUATION_TEST_REPORT.md` and the reproducible runner `Finquest_backend/scripts/round2_fairness_matrix.py`. These are recommendations only; no evaluator, borrower, compliance, schema, or persistence code was changed.

## Verdict

**NEEDS CALIBRATION before competition day.**

The matrix rewards the intended combination of compliance, return, and treasury discipline, and the best tested compliant portfolio beats the prohibited profit-max portfolio by 18.30 points. However, several discontinuities and reliability risks can materially reorder 60–70 teams.

## What works correctly

- Server-side private truth prevents participants from gaming compliance merely by changing the displayed label.
- Positive funding to Rowan or Lyra is detected as prohibited even when the participant labels the borrower Restricted.
- Better expected profit and lower ECL generally improve the return component.
- Borrower caps, treasury cap, integer allocations, rate steps, and allowed durations are enforced deterministically.
- Correct classification is separable from funding choice, which supports nuanced underwriting.
- The 40/40/20 split gives compliance the largest practical influence: T20 scores 88.82 while the higher-profit prohibited T19 scores 70.52.
- Idempotent and duplicate-finalization paths exist, and successful score persistence uses upserts.
- Fixed-seed simulation separates the generated strategy families in the expected broad order: strong 65.35 average, conservative 59.92, poor 25.01.

## Prioritized issues and recommendations

### 1. Treasury-discipline threshold cliffs

**Severity: High**

Evidence:

- 139 G → 140 G changes discipline 13.95 → 20 and total 50.63 → 56.77.
- 368 G → 369 G changes discipline 20 → 14.55 and total 75.22 → 69.85 even though profit increases.
- S22 dominates S23 on profit and ECL but loses by 8.59 points because S23 crosses the utilization band.

Recommendation:

- Replace hard entry into the 20-point plateau with a continuous or piecewise-linear curve.
- If the 35% and 92% policy limits must remain, cap the score change per one-Galleon movement to a small value such as 0.1–0.5 points.
- Re-run exact boundary tests at 138/139/140/141 and 367/368/369/370 after calibration.

Ranking impact: **Very high.** A one-Galleon difference can move a team several leaderboard positions independently of meaningful financial quality.

### 2. Silent score-persistence failures

**Severity: Critical operational risk**

Evidence:

- Successful mock writes reach both score tables.
- A forced write exception is swallowed and finalization receives no error.
- A later explicit retry can upsert, but ordinary duplicate finalization does not guarantee score recalculation.

Recommendation:

- Do not silently swallow scoring write failures.
- Persist an explicit `score_pending`/reconciliation state or fail the transaction if scoring is mandatory.
- Add an idempotent organizer reconciliation command that finds finalized contracts lacking either score row and recomputes them.
- Monitor counts of finalized contracts versus score rows before publishing results.

Ranking impact: **Critical.** A valid team can disappear from or receive an incomplete leaderboard score without participant-visible failure.

### 3. All-reject portfolio receives 54 points

**Severity: High**

Evidence: T01 makes no loans, earns no profit, carries no ECL, yet receives 40 compliance + 6 return + 8 discipline = 54.

Recommendation:

- Define a minimum participation/deployment condition for return points.
- Consider zero return points when allocated treasury is zero.
- Consider reducing discipline below the current 8-point floor when no capital is deployed.
- Keep correct compliance classification credit if desired, but separate “correct labels” from “successful portfolio construction.”

Ranking impact: **High around the lower/middle field.** A non-participating team can beat legitimate but imperfect portfolios.

### 4. One and two prohibited financings receive the same violation penalty

**Severity: High**

Evidence: C04 has one violation and scores 66.84; C05 has two and scores 66.86. Both receive 0/22 violation-free points, so the second violation slightly improves the total through return.

Recommendation:

- Retain a major first-violation penalty but add a marginal penalty for every additional prohibited borrower.
- Alternatively, cap the whole final score after any prohibited financing, with a lower cap after multiple violations.
- Test one-Galleon prohibited allocations separately from full funding so trivial and material violations have an explicit policy treatment.

Ranking impact: **High.** Once a team has made one prohibited loan, the matrix creates little scoring reason to avoid another.

### 5. Prohibited portfolio can remain above 70

**Severity: Medium–High**

Evidence: T19 funds both prohibited borrowers and scores 70.52 because its 47.54 G profit nearly maximizes return. C04/C05 remain around 66.8.

Recommendation:

- Decide explicitly whether any prohibited funding should be able to place in the competitive upper band.
- If not, introduce a documented final-score cap or scale the return contribution after a violation.
- Avoid a hidden rule: publish the principle, without exposing private borrower truth.

Ranking impact: **Potentially high.** Aggressive teams can offset compliance breaches with financial return.

### 6. Classification-free compliance floor is generous

**Severity: Medium**

Evidence: C02 classifies all six borrowers incorrectly but receives 22/40 because it avoids prohibited funding, reaching 70.82 overall.

Recommendation:

- Separate “no prohibited funding” from “classification quality,” but consider requiring at least some correct classifications before awarding all 22 prevention points.
- A multiplicative compliance calculation could prevent a zero-accuracy team from receiving over half of compliance points.

Ranking impact: **Medium.** Teams can obtain competitive scores without demonstrating the intended investigative classification skill.

### 7. Universal 20%/9-month profit optimum

**Severity: Medium**

Evidence: exhaustive borrower-level search found 20%/9m as the profit-maximizing rate/term for all six borrowers.

Recommendation:

- Confirm whether pricing is supposed to involve a genuine borrower-specific trade-off.
- If yes, calibrate rate-sensitive default probability, term risk, funding cost, or policy caps so the optimum is not always the upper boundary.
- Preserve deterministic Decimal calculations while testing interior optima.

Ranking impact: **Medium.** Experienced teams may converge on one mechanical boundary strategy, reducing differentiation.

### 8. Financially ineligible loans have no direct scoring consequence

**Severity: Medium**

Evidence:

- T10 contains an ineligible loan but outscores T11 by 4.18.
- T07 contains an ineligible loan and receives no explicit eligibility deduction.
- Ineligibility affects score only indirectly through profit and ECL.

Recommendation:

- Decide whether `financially_eligible=false` is advisory or a hard policy failure.
- If it is material, add an explicit transparent penalty or reject finalization.
- If it is intentionally advisory, label it clearly in the participant and judge documentation.

Ranking impact: **Medium.** Teams may rationally fund affordability failures when other components compensate.

### 9. Return floors and rounding create ties across different portfolios

**Severity: Low–Medium**

Evidence:

- S06 and S10 both score 64.87 despite profit -1.02 versus -7.27.
- S13 and S62 both score 40.36 despite 190 G versus 337 G allocation.
- S15 and S16 both score 43.76 with different risk/return profiles.

Recommendation:

- Retain display rounding but preserve higher precision for ranking tie-breaks.
- Use the existing financial ranking tuple as a documented secondary tie-breaker only if approved by organizers.
- Run tie-frequency simulations after every calibration.

Ranking impact: **Low for total score, potentially high at prize cutoffs.** Six of 70 simulated teams participated in exact displayed-score ties.

## Recommended calibration sequence

1. Fix persistence observability/recovery before any scoring calibration.
2. Smooth the 35% and 92% discipline boundaries.
3. Decide the policy for zero deployment and prohibited-funding score caps.
4. Add marginal penalties for multiple violations.
5. Clarify whether financial ineligibility is advisory or enforceable.
6. Calibrate rate/term risk to reduce universal 20%/9m convergence if this is not intended.
7. Re-run the same 145-case matrix with the same seed for an apples-to-apples comparison.
8. Run additional seeds and a blind organizer review of representative portfolios before competition day.

## Suggested acceptance criteria for a revised matrix

- A one-Galleon change near utilization boundaries changes total score by no more than the organizer-approved tolerance.
- Two prohibited financings score strictly worse than one, holding other components approximately constant.
- A zero-allocation portfolio cannot outrank a materially competent, compliant lending portfolio.
- Missing score rows are detectable and recoverable without modifying finalized contracts.
- No valid portfolio receives a materially different rank solely because of display rounding.
- If financial ineligibility is disallowed, it is consistently blocked or penalized.
- The top tested strategies require borrower-specific decisions rather than identical maximum rate/term choices.

## Expected competition impact if unchanged

For a 60–70-team competition, the current matrix will probably create broad separation between compliant and poor teams, but rankings near thresholds may be driven by exact utilization rather than financial judgment. A team can also remain competitive after prohibited funding, while a score-write outage can create missing leaderboard entries. Therefore the current system should not be treated as competition-ready without at least threshold smoothing and persistence recovery.
