# FinQuest Phase 5B Frontend Integration Contract

**Version:** local Phase 5B implementation, 2026-10-26  
**API prefix:** `/api/v1/treasury`  
**Authentication:** Supabase bearer token on every request

## Shared guarantees

- The API resolves active team membership and the currently released Round 2 scenario server-side.
- Every response is pinned to a published content/scenario version. Official facts, participant-authored notes, participant files, and unverified testimony retain distinct provenance/status fields.
- Locked tools return `403`; nonexistent or unreleased records/clues return `404` without hidden counts or metadata.
- Money is serialized as exact decimal strings. The frontend must not use binary floating-point for official allocation calculations.
- Errors use the application's normal `{error:{code,message,request_id}}` envelope. Treat `401` as expired/missing session, `403` as locked access, `404` as hidden/unavailable content, `409` as revision/idempotency conflict, `422` as invalid financial/evidence input, and `429` as an expensive-operation limit.
- Empty arrays are authoritative empty states. The backend never returns HTML, animation instructions, graph positions, a fraud verdict, a recommended allocation, a judge score, or a future Round 3 outcome.

## Discovery and shared workspace

### Tool registry

`GET /api/v1/treasury/tools` returns `scenario_id`, `content_version_id`, `content_version`, and ordered `tools[]`. Available/locked tools include stable ID/key, title, interaction type, description, icon key and capabilities. An `unreleased` item is deliberately redacted to a generic title with no type, description, capabilities, version, or actions.

Stable keys are `veritaserum`, `pensieve`, `griphook`, `marauders-map`, `goblins-balance`, `time-turner`, `wizengamot`, `ministry-audit`, and `snape-clues`.

`POST /api/v1/treasury/tools/{tool_key}/receipts` accepts:

```json
{"action":"reviewed","subject_key":"statement-a-test"}
```

Actions are `opened`, `viewed`, or `reviewed`. Receipts are idempotent by team/tool/subject/action and can satisfy authored prerequisites. They are not scores or proof that a claim is true.

### Evidence bridge

`GET /api/v1/treasury/evidence` returns bounded citation metadata for released official treasury evidence plus only the current team's submitted/draft files. `source_kind`, `verification_status`, `provenance`, and `type` distinguish official facts from participant artifacts. Python output and participant assertions are never automatically verified.

### Investigation notebook

- `GET /api/v1/treasury/notes?tool_key=...&borrower_key=...`
- `POST /api/v1/treasury/notes`
- `PUT /api/v1/treasury/notes/{note_id}`

Create request:

```json
{"tool_key":"veritaserum","subject_key":"borrower-a","observation":"Periods should be reconciled.","evidence_references":["68000000-0000-4000-8000-000000000001"]}
```

Update adds `expected_revision`. Notes are team-private, bounded to 200 list results, revision-controlled, version-pinned, and audit logged. A note remains participant-authored and does not finalize the loan contract. Empty state: `[]`.

## 1. Veritaserum Desk

- **Purpose:** Objective declared-versus-verified reconciliation, not guilt determination.
- **Journey:** choose a Phase 5A borrower → inspect rows/evidence → save an observation.
- **Endpoint:** `GET /borrowers/{borrower_key}/comparisons`.
- **Response:** common `ToolData` envelope with `data.records[]`. Each row includes metric, declared/verified values, periods, units, evidence IDs and `difference` (`absolute`, `percentage`, `status`, warnings).
- **Guarantees:** percentage is omitted for a zero verified denominator; missing verification, unit mismatch, period mismatch and numeric discrepancy are distinct; no fraud label is emitted.
- **States:** empty records are valid; locked is `403`; unknown borrower is `404`; malformed configured numeric data is `422`.
- **Visualization:** paired parchment records with central difference marker and evidence drawer.
- **Limit:** no server-side fuzzy search.

## 2. Pensieve Financial Memory

- **Purpose:** Historical cash-flow and reconciliation analysis.
- **Journey:** choose borrower → move through periods → inspect chart/records → cite/save.
- **Endpoint:** `GET /borrowers/{borrower_key}/history`.
- **Response:** `data.periods[]` includes authored opening/inflow/outflow/debt/closing data plus exact totals, net flow, expected closing balance, reconciliation and warnings. `data.series` is chart-ready.
- **Guarantees:** periods are chronological and never interpolated; contradictions are preserved and flagged, not repaired.
- **Empty:** empty period/series arrays.
- **Visualization:** timeline, memory cards and line/column charts; missing periods remain visibly missing.
- **Limit:** frequency depends on published content.

## 3. Griphook's Records Desk

- **Purpose:** Controlled borrower-document due diligence.
- **Journey:** browse catalog → inspect metadata → request short-lived link → mark reviewed → cite.
- **Endpoints:** `GET /borrowers/{borrower_key}/documents`; `POST /documents/{document_key}/download-url`; shared receipt endpoint.
- **Response:** released metadata only: ID, type, title, period, source, version, publication hash/size and citation ID. Signed-link response is `{url,expires_in:60}`.
- **Guarantees:** raw object paths never enter client responses; private lookup is server-side; links use private `finquest-treasury-records`.
- **States:** unreleased documents are omitted without counts; arbitrary IDs are `404`; signing failure is `502`; signing is rate limited.
- **Visualization:** filing cabinet, envelopes, record overlay and reviewed stamp.
- **Limit:** frontend renders previews; backend supplies metadata/downloads.

## 4. Marauder's Map: Financial Connections

- **Purpose:** Released ownership, affiliation and transaction relationship exploration.
- **Endpoint:** `GET /relationships?borrower_key=...&relationship_type=...`.
- **Response:** `data.nodes[]` and `data.edges[]` with stable IDs/types, direction, verification status and evidence.
- **Guarantees:** both endpoints are in the released node subset; hidden nodes/edges, totals and layout coordinates are absent. Borrower filtering returns a bounded one-hop released subset.
- **Empty:** `{nodes:[],edges:[]}`.
- **Visualization:** frontend-laid-out parchment network with evidence side panel.
- **Limit:** no arbitrary-depth or uncontrolled graph query.

## 5. Goblin's Balance

- **Purpose:** Deterministic repayment/liquidity sensitivity calculations.
- **Endpoint:** `POST /analysis/calculate`.

```json
{"borrower_key":"borrower-a","inputs":{"debt_payment":"12"}}
```

- **Response:** safe public `inputs[]` definitions (ID, label, unit, verified value, and participant-editable flag), assumptions, and `metrics[]` with ID, label, decimal/null value, unit, approved formula, input IDs, evidence IDs and warnings. Private tool content is not returned.
- **Guarantees:** only participant-editable inputs may be overridden. Formula vocabulary is `add`, `subtract`, `ratio`, `minimum`; no code is evaluated. Zero denominator returns null plus `division_by_zero`.
- **Errors:** unknown/non-editable or missing input is `422`; calls are rate limited.
- **Visualization:** balance/gauge/comparison with visible formulas.
- **Limit:** deliberately no universal risk score.

## 6. Time-Turner Strategy Lab

- **Purpose:** Compare alternative allocations with current-known Phase 5A mathematics.
- **Endpoints:** `GET/POST /strategies`; `PUT /strategies/{id}`; `POST /strategies/compare`; `POST /strategies/{id}/restore`.
- **Create/update:** `{name,allocations,assumptions}`; update adds `expected_revision`.
- **Compare:** two to five unique `strategy_ids`; result includes each authorized strategy, deltas from the first, and `future_outcomes_included:false`.
- **Restore:** requires strategy revision and optional current draft revision. It copies allocations via the Phase 5A draft service while preserving existing justification/evidence.
- **Guarantees:** the existing Phase 5A calculator validates exact budget/reserve/borrower/partial/integer rules. Save/restore never finalizes. Maximum 20 named strategies.
- **States:** empty `[]`; duplicate name/max/revision is `409`; other-team ID is `404`.
- **Visualization:** branching cards, exact treasury/exposure deltas and deliberate Restore.
- **Limit:** no defaults, attacks, secret Round 3 rules, winner or judge data.

## 7. Wizengamot Financial Hearing

- **Purpose:** Deterministic authored due-diligence questioning.
- **Endpoints:** `GET /hearings`; `POST /hearings/{question_key}/ask` with `{idempotency_key}`.
- **Opening:** safe question metadata and the team's transcript; answers are withheld until ask.
- **Ask:** persisted question/answer/speaker/provenance snapshot and evidence IDs.
- **Guarantees:** identical published facts for equally authorized teams; one transcript per team/scenario/question; stable idempotent replay. Key reuse for another question is `409`.
- **Visualization:** hearing chamber, dialogue reveal and transcript.
- **Limit:** no freeform chatbot or generated answer.

## 8. Ministry Audit Chamber

- **Purpose:** Structured participant due-diligence findings.
- **Endpoints:** `GET /audits`; `PUT /audits/{item_key}/progress`.
- **Update:** `{response,finding,evidence_references,expected_revision}`; response is `unreviewed`, `confirmed`, `concern`, or `not_applicable`.
- **Response:** checklist plus team progress and `assertions_are_verified_facts:false`.
- **Guarantees:** evidence-required items enforce references. Updates are revision-controlled/audit logged.
- **Visualization:** Ministry ledger, stamps, unresolved indicators and evidence chips.
- **Limit:** completion neither proves truth nor awards marks nor blocks Round 3.

## 9. Snape's Sealed Clues

- **Purpose:** Controlled authored hints without solution disclosure.
- **Endpoints:** `GET /clues`; `POST /clues/{clue_key}/read` with `{idempotency_key}`.
- **Response:** only clues permitted by release flag and optional UTC schedule, plus team read time.
- **Guarantees:** locked text, IDs and totals are absent; read is idempotent/audit logged. Key reuse for another clue is `409`.
- **Visualization:** sealed parchment with read/unread reveal.
- **Limit:** organizer release automation/admin UI is not Phase 5B.

## Phase 5A finalization boundary

Phase 5C continues using `/api/v1/round-2/draft` and `/api/v1/round-2/finalize`. Released treasury evidence IDs and the team's note IDs are valid references alongside its submission files. Finalization creates the same immutable Phase 5A contract and Round 3 baseline. Investigation APIs never create another contract path or wait for judge evaluation.

## Phase 5C prerequisites

1. Apply migrations 6 and 7 to an explicitly approved target.
2. Replace `test` records with reviewed published versions and upload documents through the publisher.
3. Generate/mirror frontend types from OpenAPI while retaining decimal strings.
4. Build nine distinctive components with the documented locked/error/empty states.
5. Run authenticated cross-team browser tests against a disposable hosted project.
