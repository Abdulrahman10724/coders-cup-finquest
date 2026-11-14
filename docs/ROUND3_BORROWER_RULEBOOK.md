# Round 3 borrower recovery — organizer rulebook

The team plays a Gringotts recovery officer. Six borrowers still owe the bank. The officer writes to each assigned borrower once, may ask up to three financial questions, makes one settlement offer, and has at most two chances to answer a counteroffer.

Nothing in this track is random. Every team that has not been given a special imported balance faces the same personalities, the same money, the same dialogue, and the same thresholds. Difficulty comes from the person and the books, not from a dice roll.

**Provisional assumption.** Round 2 loan records are not in this repository. The balances below are the competition defaults until an organizer imports a real outstanding balance for a team. Importing a balance scales that team's money thresholds. It does not change the personality.

All money is in Galleons (G). The game clock is 12 November 2026. Future payments must fall after that date and within 90 days. Instalments are 14 days apart.

## What the team is trying to do

Recover money the borrower can actually pay. A huge demand that the business cannot meet is a bad offer. A smaller offer that is paid now can score better than a polite promise. A warm conversation is not automatically the right conversation.

The story ending and the score are different. A file can close on good terms and still score below a tighter file that collected more cash today.

## The six borrowers

| Borrower | Business | Owed | Can pay now | Coming in | Must pay first | Benchmark for cash collected now |
|---|---|---:|---:|---:|---:|---:|
| Elara Vance | Vance Atelier & Archive | 80,000 | 18,000 | 36,000 in 21 days | 12,000 in 14 days | 14,000 |
| Rowan Thorne | Thorne Excavation Company | 64,000 | 9,000 | 40,000 in 21 days | 15,000 in 10 days | 8,000 |
| Mira Selwyn | Selwyn Glassworks | 95,000 | 27,000 | 22,000 in 30 days | 6,000 in 12 days | 20,000 |
| Cassian Vane | Vane & Meridian Factors | 120,000 | 35,000 | 50,000 in 14 days | 28,000 in 7 days | 30,000 |
| Lyra Pendelton | Pendelton Skyroute | 70,000 | 42,000 | 12,000 in 10 days | 6,000 in 5 days | 40,000 |
| Dorian Blackwood | Blackwood Conservatory | 110,000 | 35,000, of which 15,000 is admitted before the escrow question | 25,000 in 28 days | 8,000 in 9 days | 30,000 |

Realistic capacity is cash now plus the incoming payment minus the obligation. Rowan, for example, can support 9,000 + 40,000 − 15,000 = 34,000 G. An offer above that capacity is rejected.

Dorian's extra 20,000 G is a client escrow. He does not mention it unless the team asks about assets. A blunt opening can also make him less willing to reveal it.

Friendliness and recovery do not move together. Rowan is sincere and has little cash today. Lyra is dismissive and is holding 42,000 G. Mira dislikes pity. Cassian wants dates and amounts.

## How a conversation works

1. The inbox shows only borrowers assigned to the team. Outstanding debt is visible. Private cash, incoming payments, and thresholds are not.
2. The team opens one borrower and clicks **Send Greeting**. The officer introduces the outstanding matter and asks for a settlement the business can keep. The borrower answers in character. This can happen only once.
3. The team may click a written response. Each response changes that borrower's hidden trust, resistance, disclosure, and willingness. The same words do not have the same effect on every borrower.
4. The team may ask up to three of these questions, in any order, or ask none:
   - How much are you realistically able to repay at present?
   - Are you expecting any payments or incoming revenue in the coming weeks?
   - Are there any major expenses or financial obligations approaching?
   - Could you explain what has affected your ability to meet the repayment schedule?
   - Are there any assets or resources that could support a repayment arrangement?
   - What repayment arrangement do you believe you could realistically maintain?
5. Asking a question does not add points by itself. The answer is fixed for that borrower. Unasked answers stay hidden.
6. The team clicks **Proceed to the one formal offer**. Investigation closes. It does not reopen.
7. The team enters one offer: total Galleons, immediate Galleons, instalment amount, number of instalments, and the first future date when there is an instalment. The total must equal the immediate payment plus the instalments. The immediate payment cannot be more than the cash that borrower can release, even if the team never asked.
8. The borrower accepts, rejects, or makes one counteroffer.
9. If there is a counteroffer, the team gets two written responses, not two new offers. Accepting the counteroffer signs it immediately. After the second response, the file closes on an agreement or a refusal.
10. A closed file stays closed. There is no second greeting and no second offer.

## Endings

- **Positive.** An agreement was signed at or above that borrower's positive immediate amount and positive total.
- **Neutral.** An agreement was signed, but below that mark.
- **Negative.** No agreement.

Rowan's positive mark is 7,000 G now and 30,000 G in total. An agreement of 8,000 G now and 28,000 G in total is neutral, even though it collects more cash today than a 7,000 G positive agreement. The score follows the cash, not the ending.

## Worked offer

Rowan can release 9,000 G today. A client still owes the excavation company about 40,000 G, but the transfer may take three weeks. The crews are owed 15,000 G in ten days.

A useful offer leaves the wages intact and dates the rest on or after the client transfer. One offer that Rowan counters, rather than accepts, is 26,000 G in total, with 7,000 G now and two instalments of 9,500 G starting 6 December 2026. His counteroffer is 31,000 G: 7,000 G now and two instalments of 12,000 G. A later compromise of 30,000 G, still with 7,000 G now, can close the file.

An offer of 10,000 G today is refused by the system before personality is considered, because he only has 9,000 G available. An offer of 40,000 G is above the 34,000 G he can support and is rejected.

Lyra may hold 42,000 G and still refuse 40,000 G if the officer has been concessive. The same 40,000 G, with 36,000 G today, can be accepted after a firm, evidence-based conversation. The money did not change. The negotiation did.

## Scoring in one page

The full formulas are in `docs/ROUND3_BORROWER_SCORING.md`.

| Component | Weight | What it measures |
|---|---:|---|
| Financial recovery | 50% | Immediate Galleons in the signed agreement, compared with that borrower's benchmark. |
| Deal quality | 30% | Whether the signed terms fit capacity, cushion, incoming cash, dates, and a sensible total. |
| Negotiation effectiveness | 20% | Whether the dialogue, the disclosed facts, and the counteroffer response were used well. |

Future instalments are recorded and can help deal quality. They are not treated as money already collected. Skipping questions is allowed and is not an automatic penalty. Asking three questions does not add a bonus. A positive ending does not set the score.

## Fairness and limits

- Personalities, books, dialogue, and thresholds are fixed in `Finquest_backend/app/round3/borrowers/catalog.py`.
- One session per team and borrower.
- One greeting.
- At most three questions.
- Exactly one formal offer.
- At most two negotiation responses after a counteroffer.
- No text box for free-typed strategy. The team clicks the written choices.
- Teams cannot open, read, or submit another team's file.
- Teams cannot send the hidden state or a score to the server.
- The organizer can change the three weights in `round3_borrower_scoring_weights`, provided they still sum to 1.00.
- The organizer assigns borrowers with `POST /api/v1/admin/round-3/borrower-assignments`.
- The organizer reads every file with `GET /api/v1/admin/round-3/borrower-records`.

## Example of a limit

A team that asks Rowan about the contract, the wages, and the cash in the chest has used all three questions. The cause of the flood, the equipment, and his own proposed arrangement stay hidden. The team can still make the offer. It cannot ask a fourth question after the offer screen, even if it asked none beforehand.
