# THE HOLLOW LEDGER: VAULT ZERO PROTOCOL

## Product and Gameplay Plan

## 1. Overview

Build an immersive, Harry Potter-themed FinTech and Data Science
investigation inside Gringotts Wizarding Bank. The bank's official
ledger looks consistent, but its records contradict actual balances,
repayments, identities, and transfers.

Teams investigate the corrupted ledger, trace the hidden financial
network to Vault Zero, and protect the bank before **the Ninth Bell**
finalizes the compromised records.

-   **Vault Zero** is the destination and centre of the conspiracy.
-   **The Ninth Bell** is the deadline that will lock the corrupted
    records as official.
-   The objective is not merely to find fraud: teams must stop
    suspicious settlement while protecting legitimate customers and
    keeping the bank operational.

## 2. Event Constraints

-   **Duration:** 2 hours total.
-   **Teams:** approximately 20--40, with 2--4 participants per team.
-   **Frontend:** Next.js + React.
-   **Backend:** Python + FastAPI.
-   **Database:** PostgreSQL; Supabase may be used for development.
-   **Access:** unique team codes.
-   **Gameplay:** built-in analysis tools; no external AI or internet
    required to participate.
-   **Difficulty:** progressively harder, with tasks based on evidence
    and decision-making.
-   **Core rule:** the backend is authoritative. The browser displays
    results and animations but never decides scores, clues, or
    bank-state changes.

## 3. Story and Characters

### Opening --- The Coin That Came Back

Gringotts' central ledger marks transactions as settled, but vault
balances do not reconcile. Loans appear repaid without reliable
evidence, and customer identities connect to suspicious accounts. The
bank warns that the Ninth Bell will soon finalize the current ledger.
Teams are appointed as investigation units and sent to Mission Control.

Use Harry Potter characters as story roles, subject to licensing: -
**Gringotts goblin official:** explains bank operations and
constraints. - **Hermione:** encourages evidence-based analysis. -
**Dumbledore:** explains the wider stakes and warns against rushed
conclusions. - **Snape:** provides ambiguous information that must be
verified. - **Voldemort:** potential hidden antagonist whose involvement
must be established through clues. - **Harry:** connects the
investigation to the wider wizarding-world threat.

Participants must not need prior knowledge of the books or films to
solve the tasks. Put all required facts and rules inside the game.

## 4. Three-Round Story

Each round follows the same loop: story transition → mission brief →
investigation/decision → submission → server-side evaluation →
clue/state update → story resolution.

### Round 1 --- The Ledger of Perfect Borrowers

**Focus:** data quality, loan reconciliation, and suspicious records.

Teams compare customer, loan, repayment, and transaction records. They
identify duplicates, inconsistent repayment claims, and suspicious
borrowers, then rank findings using evidence.

**Story reveal:** repeated transaction references show that the
discrepancies are coordinated, not isolated errors. Teams discover that
the Ninth Bell will make the compromised records difficult to reverse.

**Gameplay result:** validated findings add evidence to the story log
and reveal the first underground-map node.

### Round 2 --- The Silent Run: Faces Without Shadows

**Focus:** liquidity management, fraud patterns, identity links, and
false-positive control.

News of the ledger problem spreads and customers begin withdrawing gold.
Teams must manage limited liquidity while investigating linked accounts,
identities, and transactions. They decide which cases to investigate or
temporarily hold, while avoiding unnecessary harm to genuine customers.

**Story reveal:** the reported balances do not match accessible funds. A
coordinated network of suspicious accounts points toward a hidden
destination. Team decisions affect liquidity, customer confidence,
payment capacity, and fraud exposure in the final round.

**Gameplay result:** teams unlock connected evidence and a route toward
Vault Zero.

### Round 3 --- The Descent to Vault Zero: The Ninth Bell

**Focus:** evidence synthesis, exposure estimation, and final
settlement.

Teams combine findings from the first two rounds to trace the
transaction route, estimate the financial exposure, identify what is
known versus uncertain, and submit an evidence-based case. As the Ninth
Bell approaches, they choose which records to verify, which transfers to
hold, which payment flows to protect, and how much liquidity to reserve.

**Important trade-off:** freezing everything must not be the automatic
winning strategy. It may stop fraud but also block legitimate payments
and damage customer confidence. Allowing everything through also carries
risk.

**Final reveal:** Vault Zero is the endpoint of the manipulated
financial network. The final outcome depends on investigation accuracy,
evidence quality, remaining fraud exposure, liquidity/capital health,
payment continuity, customer harm, and whether actions follow the rules
and budget.

## 5. Two-Hour Schedule

  ------------------------------------------------------------------------
  Segment                                       Time Purpose
  --------------------- ---------------------------- ---------------------
  Opening cinematic and                        5 min Establish Gringotts,
  briefing                                           the corrupted ledger,
                                                     characters, and Ninth
                                                     Bell

  Join and tutorial                            5 min Team access and
                                                     interaction basics

  Round 1 --- The                             25 min Reconcile records and
  Ledger of Perfect                                  identify suspicious
  Borrowers                                          loans

  Round 2 --- The                             30 min Manage withdrawals
  Silent Run: Faces                                  and investigate the
  Without Shadows                                    fraud network

  Round 3 --- The                             35 min Connect evidence and
  Descent to Vault                                   make the final
  Zero: The Ninth Bell                               intervention

  Results and closing                         10 min Show outcomes and
  reveal                                             announce winners

  Buffer                                      10 min Handle delays or
                                                     transitions

  **Total**                              **120 min** 
  ------------------------------------------------------------------------

The organizer controls the official clock. The backend records round
start/end times and rejects late submissions unless an organizer
explicitly reopens the round. Cinematics should be short and skippable
according to organizer settings.

## 6. Player Journey and Main Screens

Participants enter a team code, see the opening scene, and arrive in
Mission Control. They inspect data, submit findings or financial
decisions, receive backend-confirmed results, unlock clues, and carry
their state into the next round. Refreshing or reconnecting must restore
the authoritative game state.

### 10.1 Main screens

-   **Join:** team code, validation, and clear connection/error states.
-   **Opening cinematic:** video or animated scene, captions, and
    skip/replay policy.
-   **Mission Control:** current objective, official timer, bank
    indicators, underground map, and story/evidence log.
-   **Investigation workspace:** searchable/filterable tables, field
    definitions, charts/graph views, evidence selection, and submission
    form.
-   **Decision workspace:** current bank state, available actions and
    costs, justification, confirmation, and before/after results.
-   **Clue reveal:** show only after backend confirmation; add the clue
    to the map and story log.
-   **Results:** score categories, final bank outcome, consequences, and
    leaderboard when released by the organizer.

## 7. Product and Gameplay Rules

-   Use synthetic or appropriately licensed data; never use real
    personal or financial data.
-   Give participants built-in table filters, sorting, basic charts, a
    graph view, a data dictionary, and structured answer forms. CSV
    download may be optional.
-   Keep hidden answer keys and fraud ground truth on the server.
-   Use deterministic scoring and simulation rules so judging is
    reproducible.
-   Give partial credit where appropriate and penalize unsupported
    answers and harmful false positives.
-   The same initial bank state and action sequence must produce the
    same simulated outcome.
-   Capital and liquidity are different: capital absorbs losses;
    liquidity covers immediate withdrawals and payments.
-   The backend validates team sessions, active rounds, deadlines,
    submissions, financial actions, scores, clues, and final outcomes.
-   Persist team state, accepted submissions/actions, clues, scores, and
    important event transitions.
-   Use idempotency protection so a retry cannot apply the same action
    twice.
-   The frontend must never show success or animate an unlock before the
    backend confirms it.
-   Essential assets should be served locally. Core gameplay must not
    depend on external AI APIs or third-party URLs.
-   If public/sponsored use of Harry Potter names, characters, logos,
    film clips, music, or other franchise assets is planned, confirm
    licensing. If permission is unavailable, use an original
    wizarding-bank setting and original characters.

## 8. Architecture at a Glance

-   **Next.js + React:** participant experience, interactive data tools,
    map, animations, organizer console, and results.
-   **FastAPI:** authentication, round control, submission validation,
    deterministic scoring, financial simulation, clue/story progression,
    and organizer endpoints.
-   **PostgreSQL:** teams, sessions, rounds, state, submissions,
    actions, clues, scores, and audit history.
-   **Organizer console:** start/pause/end rounds, monitor progress,
    manage submissions, and release results.
-   **Request flow:** frontend submits → backend validates and evaluates
    → database stores the result → backend returns confirmed
    state/events → frontend updates UI and plays animations.

Detailed application folders are in `structure.md`; the logical database
tables are in `database-schema.md`.

## 9. Scoring and Final Outcome

Scoring should cover: - Data analysis and evidence quality. - Fraud
detection and meaningful relationship discovery. - Feasible financial
decisions. - Customer protection and false-positive control. - Final
settlement quality and bank stability. - Clear justification and correct
evidence references.

Centralize weights in versioned configuration. Use partial credit where
appropriate, document tie-breaks, and retain an audit trail so scores
can be explained.

## 10. Story Events and Animation

Use short cinematic moments for the opening, major reveal(s), Vault
Zero, and the Ninth Bell finale. Use React/CSS/SVG animations for
evidence highlighting, map routes, vault-node unlocks, bank gauges,
story-log entries, and bell symbols.

The backend returns stable event identifiers such as `ROUND_STARTED`,
`FINDING_CONFIRMED`, `CLUE_UNLOCKED`, `ACTION_APPLIED`,
`ROUTE_DISCOVERED`, `ROUND_CLOSED`, and `FINAL_SETTLEMENT_COMPLETE`. The
frontend maps these to approved animations. Reconnecting must not replay
old events as if they were new.

Provide captions, readable information without sound, reduced-motion
behaviour, and clear text/icons rather than colour alone.

## 11. Security and Reliability

-   Isolate every team's private state, clues, answers, and score.
-   Derive team identity from the authenticated session, not a
    client-supplied team ID alone.
-   Keep answer keys, hidden labels, and organizer endpoints out of
    participant access.
-   Validate all action values and financial limits on the server.
-   Keep secrets out of logs and audit payloads.
-   Prepare database backup/restore and an organizer recovery procedure.
-   Test simultaneous submissions from 20--40 teams, refresh/reconnect,
    duplicate submits, round closure, API/database errors, and server
    restart.
