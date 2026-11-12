# Round 3 borrower recovery — backend guide

This is the borrower conversation, investigation, settlement, and scoring system. It does not sell assets or control outflows. Those remain separate Round 3 tracks.

The dialogue is prewritten. No external language model is called.

## Responsibilities

| Piece | Responsibility |
|---|---|
| Next.js | Inbox, chat, question buttons, the one offer form, negotiation choices, and the score panel. It displays the API payload. It does not decide acceptance or points. |
| FastAPI | Team identity, scene rules, question limits, offer checks, counteroffers, the two negotiation turns, and the score. |
| Supabase PostgreSQL | Assignments, one session per team and borrower, the message history, offers, agreements, scheduled payments, and scores. |
| `catalog.py` | The six borrower personalities, money facts, dialogue, thresholds, and endings. This is the file to edit. |

Round 2 loan tables are not in this repository. Until an organizer imports a balance, every team faces the same provisional figures in the catalog.

## Folder map

```text
Finquest_backend/app/round3/borrowers/
  catalog.py          facts, dialogue, thresholds, endings
  engine.py           offer decision, counteroffer, scoring
  service.py          the state machine and API view
  scoring.py          the three weights
  round2_bridge.py    future loan import
  memory.py           in-memory store used by tests
  money.py            Galleon rounding and the game date
Finquest_backend/app/api/v1/borrower_negotiation.py
Finquest_backend/app/repositories/borrower_negotiation.py
Finquest_backend/supabase/migrations/20261112000200_round3_borrower_negotiation.sql
Finquest_backend/supabase/migrations/20261112000300_round3_borrower_seed.sql
Finquest_backend/supabase/migrations/20261112000400_round3_borrower_scoring.sql
Finquest_Frontend/frontend/src/features/round-three/borrower-messaging.tsx
Finquest_Frontend/frontend/src/features/round-three/borrower-session.ts
```

`borrower-data.ts` is the old local mock. The live desk does not import it.

## Database

The API uses the server database role. Participant browser keys are not granted `SELECT` on these tables, so a team cannot read another team's rows or the hidden negotiation numbers through PostgREST. Row Level Security is still enabled, and team policies exist for a later grant.

| Table | What it stores |
|---|---|
| `round3_borrowers` | Shared reference profile and money columns. Runtime dialogue is still read from `catalog.py`. |
| `round3_borrower_assignments` | Which borrowers a team may contact. One row per team and borrower. |
| `round3_borrower_sessions` | One session per team and borrower. Status, scene, and the hidden 0–100 state. |
| `round3_borrower_messages` | Ordered transcript. |
| `round3_borrower_questions` | At most one row per question. The answer text and the disclosed facts. |
| `round3_borrower_offers` | Exactly one formal offer. Updates and deletes are rejected by a trigger. |
| `round3_borrower_counteroffers` | The borrower's counteroffer, separate from the formal offer. |
| `round3_borrower_negotiation_turns` | Turn 1 and turn 2 only. |
| `round3_borrower_agreements` | The signed total, the immediate cash, and the narrative ending. |
| `round3_borrower_scheduled_payments` | Future instalments only. Immediate cash is not stored as a scheduled payment. |
| `round3_borrower_scores` | Component points, the final score, collected cash, committed recovery, and the explanation JSON. |
| `round3_borrower_decisions` | Idempotency keys. A repeated greeting, choice, question, offer, or negotiation turn cannot insert twice. |
| `round3_team_loan_overrides` | Optional future outstanding balance for one team. Empty until import. |
| `round3_borrower_scoring_weights` | The 50 / 30 / 20 weights. They must sum to 1.00. |

A closed session cannot change status, scene, or hidden state. That rule is in `private.reject_borrower_reopen()`.

The seed migration assigns all six borrowers to every team that already has `status = 'active'`. A team created later needs `POST /api/v1/admin/round-3/borrower-assignments`.

## API

All paths are under `/api/v1`. The caller must send `Authorization: Bearer <Supabase access token>`. The team is taken from `team_members`. The client cannot send trust, resistance, disclosure, settlement willingness, an acceptance flag, or a score. Those fields are rejected by the request models.

| Method | Path | Effect |
|---|---|---|
| GET | `/round-3/borrowers` | Assigned inbox. |
| GET | `/round-3/borrowers/scores` | This team's score report. |
| GET | `/round-3/borrowers/{id}` | Public profile and status. Outstanding debt is visible. Cash, inflows, and thresholds are not. |
| POST | `/round-3/borrowers/{id}/conversations` | Open or return the one session. Does not send a greeting. |
| POST | `/round-3/borrowers/{id}/greeting` | Send the greeting once. |
| GET | `/round-3/borrowers/{id}/scene` | Current transcript, choices, and allowed actions. |
| POST | `/round-3/borrowers/{id}/choices` | Submit one dialogue choice. |
| GET | `/round-3/borrowers/{id}/questions` | Questions still available. |
| POST | `/round-3/borrowers/{id}/questions` | Ask one question. Maximum three. |
| POST | `/round-3/borrowers/{id}/proceed` | Close investigation and open the offer stage. |
| POST | `/round-3/borrowers/{id}/offers` | Submit the one formal offer. |
| GET | `/round-3/borrowers/{id}/counteroffer` | The counteroffer, or 404 if there is none. |
| GET | `/round-3/borrowers/{id}/negotiation` | Current negotiation view. |
| POST | `/round-3/borrowers/{id}/negotiation` | Use one of the two negotiation opportunities. |
| GET | `/round-3/borrowers/{id}/outcome` | Closed outcome, or 409 while the file is open. |
| GET | `/round-3/borrowers/{id}/score` | Score breakdown, or 409 before the file closes. |
| GET | `/admin/round-3/borrower-records` | Organizer view of every team's sessions. |
| POST | `/admin/round-3/borrower-assignments` | Assign one borrower to one team. |
| POST | `/admin/round-3/borrower-loans` | Import one future outstanding balance. |

An unassigned borrower returns 404. Another team's session is not readable because every query is filtered by the caller's team.

## Conversation engine

Hidden state starts from the catalog and stays on the server:

- `trust` 0–100
- `resistance` 0–100
- `disclosure` 0–100
- `settlement_willingness` 0–100

Each dialogue choice and each question has its own effects in `catalog.py`. The same choice does not help every borrower. A friendly line lowers Lyra Pendelton's willingness to pay. A precise line raises Cassian Vane's. Effects are clamped inside 0–100 by `apply_effects` in `engine.py`.

Scenes are an explicit graph. The opening scene has three choices. Each branch has two choices and then a ready scene. The team may also skip straight from the greeting to questions or to the offer. Questions are optional.

```mermaid
stateDiagram-v2
  [*] --> Unopened
  Unopened --> InConversation: Send greeting
  InConversation --> InConversation: Dialogue choice or optional question
  InConversation --> OfferStage: Proceed to formal offer
  OfferStage --> Accepted: Offer accepted
  OfferStage --> Rejected: Offer rejected
  OfferStage --> Negotiating: Counteroffer
  Negotiating --> Negotiating: First response continues
  Negotiating --> Accepted: Accept counteroffer or compromise
  Negotiating --> Rejected: Second response fails
  Accepted --> [*]
  Rejected --> [*]
```

Investigation closes forever at the offer stage. A fourth question, a second offer, and a third negotiation turn are rejected. A closed file cannot be greeted or negotiated again.

## Offer and counteroffer

`validate_offer` in `engine.py` checks the numbers before any personality rule runs:

- total is positive and not above the outstanding balance
- immediate payment is not above the cash that borrower can actually release
- immediate payment is not above the total
- total equals immediate payment plus instalment amount times count
- an immediate-only offer has no date
- the first future date is after 12 November 2026
- the last instalment, spaced 14 days apart, is within 90 days of that date

`decide_offer` then applies the borrower rule:

- `band` for Elara, Rowan, Mira, and Cassian. A high willingness can lower the floor. Very low willingness or very high resistance raises it. The total must also sit in the accept band, the immediate payment must sit in its band, and any instalment must fit the net inflow on or after the inflow date.
- `lyra` also requires willingness at or above her gate. A soft conversation keeps a large offer in counteroffer territory.
- `dorian` has a smaller path that uses only the operating drawer, and a larger path that requires the escrow question to have raised disclosure.

An amount above capacity is rejected. A serious but imperfect offer produces the catalog counteroffer. Accepting that counteroffer on the first negotiation turn closes the file immediately.

Negotiation choice resolutions are `accept_counter`, `compromise`, `reject`, `continue`, or `state_gate`. Turn 2 is not allowed to continue. The gate reads willingness or disclosure after the choice effects. Lyra's firm line and Dorian's escrow line use gates. Rowan's two turns used in the main test do not: the first continues, the second compromise closes.

Narrative endings are chosen only at the end, from `positive_immediate` and `positive_total` in the catalog. They are stored on the agreement and are not an input to the score.

## Scoring

The formulas are in `engine.py` and explained in `docs/ROUND3_BORROWER_SCORING.md`. The weights live in `scoring.py` and in `round3_borrower_scoring_weights`. When the database row exists, the API uses it.

Financial recovery scores immediate cash received against that borrower's benchmark. Scheduled payments are committed recovery and are excluded from collected cash.

## Security

- Team id comes from `team_members` for the verified Supabase user.
- Assignment is checked before every read and write.
- Offer, choice, and question models use `extra = forbid`.
- The session view returned to the browser does not include the four hidden numbers.
- Decision keys plus a transaction advisory lock stop a double submit from creating two offers or two turns.
- Offers and decision keys cannot be updated or deleted in SQL.

## Future Round 2 import

Do not point this code at a Round 2 table that is not in the repository. `UnavailableRound2Source.funded_loans()` raises `Round2NotAvailable` on purpose.

When a real export exists, adapt each row into `Round2LoanRecord` and call `import_round2_loan`, or use the organizer endpoint:

```http
POST /api/v1/admin/round-3/borrower-loans
{
  "team_id": "...",
  "borrower_id": "rowan-thorne",
  "outstanding_balance": "32000",
  "original_disbursed_amount": "64000"
}
```

That writes `round3_team_loan_overrides` for that team only. `scale_borrower` then scales the money thresholds by `imported outstanding / catalog outstanding`. Personality, dialogue, and the non-money gates stay the same. Other teams keep the catalog balance until they have their own override.

## Where a rule lives

| Rule | Location |
|---|---|
| Borrower facts and dialogue | `catalog.py` |
| Weights | `scoring.py` and the scoring migration |
| Offer arithmetic and acceptance | `engine.py` `validate_offer`, `decide_offer` |
| Score | `engine.py` `score_session` |
| Three-question and two-turn limits | `service.py`, also SQL checks |
| One session | unique `(team_id, borrower_id)` |
| Closed file | `service.py` and `private.reject_borrower_reopen` |
| Team boundary | `PostgresBorrowerStore.team_id` |
