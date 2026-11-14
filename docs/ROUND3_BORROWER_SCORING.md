# Round 3 borrower scoring

The score is calculated by `score_session` in `Finquest_backend/app/round3/borrowers/engine.py`. The browser only displays that result.

Each component is a number from 0 to 100. The final score is also from 0 to 100.

```text
final = (financial recovery × 0.50) + (deal quality × 0.30) + (negotiation effectiveness × 0.20)
```

The weights are `DEFAULT_WEIGHTS` in `app/round3/borrowers/scoring.py`. If the table `round3_borrower_scoring_weights` contains the row `default`, the API uses that row instead. The three weights must sum to 1.00. Change the row, or the Python defaults, in that one place. Do not edit the multiplication inside individual borrowers.

Amounts are rounded to four decimal places, which is how the rest of the API stores Galleons.

## What is collected cash

The competition score uses **collected immediate cash**, not the promised total.

- Collected cash is the immediate payment on a signed agreement. If there is no agreement, it is 0.
- Committed recovery is the signed total, including future instalments. It is stored and shown. It is not added to collected cash.
- A narrative ending does not enter the formula.

This is deliberate. A borrower can sound satisfied and still have paid little today. A neutral agreement can collect more cash than a positive one.

## Financial recovery — weight 0.50

Each borrower has a recovery benchmark in the catalog. It is the immediate cash a strong settlement should collect from that borrower, not a comparison with the other five.

```text
if there is no agreement:
    recovery = 0
else:
    recovery = min(100, collected immediate cash / benchmark × 100)
```

Rowan's benchmark is 8,000 G. An agreement that pays 7,000 G now scores:

```text
7,000 / 8,000 × 100 = 87.5000
```

An agreement that pays 8,000 G now scores 100. Paying more than the benchmark cannot score more than 100. The offer validator also stops an immediate payment above the cash the borrower can release, so the benchmark is reachable only when that cash exists.

The weighted part is `87.5000 × 0.50 = 43.7500`.

## Deal quality — weight 0.30

This component looks at the shape of the signed agreement. It does not award the Galleon total a second time. If there is no agreement, deal quality is 0.

| Check | Maximum | Rule |
|---|---:|---|
| Realistic total | 25 | The signed total is between the minimum viable settlement and repayment capacity. |
| Affordable immediate payment | 20 | The immediate payment leaves at least the configured operating cushion. |
| Supported schedule | 25 | Future instalments fit incoming cash after obligations and start on or after the inflow date. See the reductions below. |
| Realistic dates | 15 | There is no future date, or every future date is after 12 November 2026 and within 90 days. |
| Settlement adequacy | 15 | Configurable capacity/benchmark ratio bands (see `settlement_adequacy.py`). Replaces the older fixed sensible-compromise band. A realistic low settlement against low capacity is not unfairly penalized; an unnecessarily low settlement against high capacity scores poorly. |

Supported schedule is reduced when the structure is weaker:

- 25 when there is little net inflow (under 10,000 G) and no instalment is needed.
- 25 when instalments are covered by the net inflow and the first date is on time.
- 12 when the amount fits but the date is earlier than the inflow.
- 10 when a large net inflow was left unused.
- 0 when instalments are larger than the net inflow.

Rowan's signed compromise of 30,000 G, with 7,000 G now and two later payments of 11,500 G from 6 December 2026, passes all five checks: 25 + 20 + 25 + 15 + 15 = 100. The weighted part is 30.

His capacity is 34,000 G. His cushion is 1,000 G, so 7,000 G from a 9,000 G chest still passes. His sensible band starts at 28,000 G. The client transfer is dated 21 days after 12 November 2026, which is 3 December 2026, and 6 December is on time.

## Negotiation effectiveness — weight 0.20

This is the sum of three parts, clamped from 0 to 100.

### Dialogue — up to 40

Each written response has a `strategic_value` from 0 to 100 in the catalog. The part is the average of the values used, multiplied by 0.40.

If the team sends no dialogue choice, this part stays at 20. That is a neutral result. It is not a punishment for skipping questions, and it is not a reward for sounding kind.

Rowan's opening line "I understand your situation. We would like to find a workable arrangement." has strategic value 80.

```text
80 / 100 × 40 = 32
```

His firm opening has strategic value 32, because a threat raises his resistance and does not help the crews pay.

### Information — up to 30

The part starts at 18. Skipping every question therefore does not zero the negotiation score.

The final agreement is compared with the facts the team actually heard. If there is no agreement, the formal offer is used. Facts that were never asked cannot help or hurt this part.

| Question | Credit of +4 | Reduction of −4 |
|---|---|---|
| Current cash | The immediate payment is above zero and within the admitted cash. | The immediate payment is above the admitted cash and the asset question was never asked. |
| Incoming payment | A future instalment fits the disclosed amount and date. | A future instalment contradicts that amount or date. Using none of it scores 0, not −4. |
| Obligation | The first instalment is after the disclosed obligation. | A future instalment is due on or before it. No instalment scores 0. |
| Assets | Extra disclosed cash is actually used in the immediate payment. | No extra cash was disclosed, so the question scores 0. Leaving an escrow unused also scores 0. |
| Proposed arrangement | The signed total is within 15% of a serious proposal. | The signed total is under half of a serious proposal. A proposal below that borrower's acceptance floor, such as Lyra's low opening number, scores 0 if copied. |
| Cause of the difficulty | Always 0. The story explains the delay and does not change the figures. | None. |

The result is clamped between 0 and 30.

In the main Rowan example the team hears the 40,000 G contract and the 15,000 G wages. The signed instalments fit both, so the part is 18 + 4 + 4 = 26. The other four questions were not asked and add nothing.

### Counteroffer response — up to 30

Each negotiation choice has an `effectiveness` value.

- The original offer is accepted with no counteroffer: 30.
- The original offer is rejected before a counteroffer: 8.
- There is an agreement after negotiation: the average effectiveness of the choices used, multiplied by 0.30.
- Negotiation ends without an agreement: that average multiplied by 0.15, so a failed file cannot collect the full response points.

Rowan's "keep the later payments tied to the contract" choice has effectiveness 60. The following compromise has effectiveness 80.

```text
(60 + 80) / 2 = 70
70 / 100 × 30 = 21
```

Dialogue 32 + information 26 + response 21 = 79. The weighted part is `79 × 0.20 = 15.8000`.

## Worked final score

Rowan compromise, 7,000 G collected now, 30,000 G committed, positive ending:

```text
43.7500 + 30.0000 + 15.8000 = 89.5500
```

The positive ending is stored beside the score and is not one of the inputs.

A different Rowan agreement of 8,000 G now and 28,000 G in total is a **neutral** ending, because 28,000 G is below his 30,000 G positive total. Recovery is `8,000 / 8,000 × 100 = 100`, which is higher than 87.5000. The neutral file wins the recovery component. That is the intended split between story and score.

If Rowan rejects the file, collected cash is 0, recovery is 0, and deal quality is 0. Dialogue and information can still leave a small negotiation score. The ending is negative.

## Edge cases

- No questions and a clean accepted offer can still score well. The information part starts at 18, and a clean acceptance scores 30 on the response part.
- Three irrelevant questions do not add 12 points. A question with no bearing on the signed terms adds 0.
- A question whose answer is contradicted by the instalment date loses 4.
- Dorian can accept a larger immediate payment only after disclosure is high enough, which the asset question is written to do. Using that escrow can raise recovery toward the 30,000 G benchmark. Merely asking about it, and then signing the smaller drawer offer, does not get the asset credit.
- Lyra's own suggestion of a smaller quiet payment is below her acceptance floor. Matching it is not treated as informed use.
- An imported Round 2 balance scales the benchmark and the other money thresholds by the same ratio. The formulas do not change.
- The same stored choices, questions, and agreement always produce the same score. There is no random term.

## Changing the weights

In SQL, after the scoring migration:

```sql
update public.round3_borrower_scoring_weights
set financial_recovery = 0.60,
    deal_quality = 0.25,
    negotiation_effectiveness = 0.15,
    updated_at = now()
where weight_key = 'default';
```

The row will reject a combination that does not add up to 1.00. Teams that have already closed a file keep the score that was stored. Later files use the new weights. To change the Python fallback used when the table is missing, edit `DEFAULT_WEIGHTS` only.
