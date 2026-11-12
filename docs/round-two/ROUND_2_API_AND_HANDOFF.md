# Round 2 API and Handoff

Base path: `/api/v1/round-2`. All endpoints require `Authorization: Bearer <Supabase access token>`. Team identity comes from the authenticated user's active `team_members` row; clients must not send a team ID.

## Endpoints

| Method/path | Purpose |
|---|---|
| `GET /scenario` | Released public scenario and borrowers |
| `GET /bootstrap` | Recommended one-call startup: scenario, official session, draft, optional receipt |
| `GET /draft` | Create/load current team draft |
| `PUT /draft` | Revision-safe team draft save |
| `POST /finalize` | Idempotent immutable six-borrower finalization |
| `GET /contract` | Latest current-team receipt/contract |
| `GET /contracts/{contract_id}` | Current-team contract lookup |
| `GET /handoff` | Typed immutable current-team Round 3 input |
| `GET /results` | Current-team evaluation after an official result publication only |

## Bootstrap (`round2-bootstrap-v1`)

```json
{
  "schema_version": "round2-bootstrap-v1",
  "scenario": { "content_version": 2, "ruleset_version": "r2-financial-v1", "public_content": {} },
  "session": { "started_at": "...", "ends_at": "...", "server_now": "...", "status": "active" },
  "draft": { "revision": 1, "decisions": [], "interface_state": {}, "graph_progress": {} },
  "contract": null
}
```

`public_content` contains public dossiers, all 42 documents, graphs, policies, and published rules. It never contains `organizer_truth`.

## Draft save

```json
{
  "scenario_version": 2,
  "expected_revision": 3,
  "allocations": { "elara": "80", "rowan": "0" },
  "justification": "",
  "evidence_references": [],
  "decisions": [
    {
      "borrower_id": "elara",
      "rejected": false,
      "allocation": "80",
      "annual_interest_rate": "10",
      "rate_confirmed": true,
      "duration_months": 6,
      "compliance_assessment": "Eligible under the published policy",
      "manual_calculations": { "fcf": "90" },
      "recheck_flags": {},
      "evidence_citations": [{ "document_id": "elara-doc-1", "why": "Cash-flow evidence" }],
      "evidence_pins": ["elara-doc-1"],
      "attestation": "Team confirms its review.",
      "saved": true
    }
  ],
  "interface_state": { "game_state": {} },
  "graph_progress": { "elara": ["node-id"] }
}
```

The real request contains one decision per currently investigated borrower and at finalization exactly six. Evidence must belong to that borrower. The response is the stored draft with an incremented `revision` and server-calculated allocation totals. A stale `expected_revision` is rejected; callers must reload instead of blind retry/overwrite.

## Finalization and receipt

```json
{ "idempotency_key": "9ec7730c-a8ed-4aa8-a7f6-21c84e42f601", "expected_revision": 4 }
```

The server requires an active session, matching content/revision, six unique saved decisions, compliance assessment and attestation for each borrower, a confirmed allowed rate for approvals, allowed duration, request bounds, and total allocation at or below 400 G. It ignores participant profit/risk truth and recalculates the contract.

The response is `round2-contract-v1`, including `receipt_code`, `finalized_at`, totals, six lines, authoritative calculations, and `baseline_id`. Repeat the same idempotency key to retrieve the same result; do not generate a new key while retrying an unknown network outcome.

## Results (`round2-results-v1`)

Before a `results_publications` row is officially `published`, `GET /results` returns `ROUND_NOT_AVAILABLE`. After release it returns only the authenticated team's receipt, portfolio evaluation, compliance evaluation, and scoring evaluation.

## Round 3 handoff (`round2-handoff-v1`)

```json
{
  "schemaVersion": "round2-handoff-v1",
  "teamId": "...",
  "round2SubmissionId": "...",
  "scenarioVersion": 2,
  "rulesetVersion": "r2-financial-v1",
  "totalAllocated": "350.0000",
  "remainingTreasury": "50.0000",
  "approvedBorrowerCount": 4,
  "rejectedBorrowerCount": 2,
  "finalizedAt": "...",
  "borrowers": [
    {
      "borrowerId": "elara",
      "borrowerName": "...",
      "decision": "APPROVED",
      "allocatedAmount": "80.0000",
      "annualInterestRate": "10.0000",
      "durationMonths": 6,
      "monthlyInstalment": "...",
      "totalInterest": "...",
      "adjustedPD": "...",
      "LGD": "...",
      "ECL": "...",
      "expectedNetProfit": "..."
    }
  ]
}
```

Rejected borrowers remain explicit with zero allocation. This endpoint reads the immutable contract; it does not recalculate historical results and does not modify Round 3.

## Error envelope and codes

The API uses the existing envelope, with structured details preserved as `code` and `message`. Relevant codes are:

- `UNAUTHORIZED` — missing/invalid Supabase token (existing auth layer);
- `ROUND_NOT_AVAILABLE` — closed/unpublished scenario, missing contract, or unreleased results;
- `ROUND_EXPIRED` — team session deadline passed;
- `INVALID_BORROWER`, `INVALID_DOCUMENT`, `INVALID_ALLOCATION`, `INVALID_RATE`, `INVALID_DURATION`;
- `TREASURY_EXCEEDED`;
- `DRAFT_CONFLICT` / HTTP 409 for stale revision;
- `ALREADY_FINALIZED` / HTTP 409 for sealed draft;
- `SCENARIO_VERSION_MISMATCH`;
- `SERVICE_UNAVAILABLE`.

Some retained legacy finance paths still return the existing generic HTTP detail rather than every new symbolic code. The v2 bootstrap/draft/finalization/results path uses structured codes for its new validation branches.

## Integration rules

- Call bootstrap once on page entry and cache its public scenario for the session.
- Derive countdown from `ends_at` adjusted by `server_now`; never reset it locally.
- Serialize saves and always send the most recently returned revision.
- On 409, reload bootstrap/draft and ask the participant to review the newer team state.
- Treat frontend calculations as working notes only.
- Keep the finalization idempotency key stable across transport retries.
- Do not render organizer truth or private evaluation before `/results` permits it.

