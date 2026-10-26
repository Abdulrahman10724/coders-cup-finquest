# FinQuest Competition Content Guide

The single authoring source is [`competition-content/`](competition-content/). Frontend code must never import this directory. Participant content becomes visible only after validation, an explicit publish command, database activation, existing round release gates, and authorized backend APIs.

## Layout

- `manifest.json`: ordered inventory of authored files.
- `schemas/content.schema.json`: portable metadata contract.
- `round-N/round.json`: round title, sequence, and description.
- `round-N/questions/*.json`: participant-safe question copy, deliverables, tools, and dataset keys. Private answer/rubric data stays under the file's `private` key and is written only to the private schema.
- `round-N/datasets/*.dataset.json`: immutable dataset identity and versioned Storage target.
- `round-N/datasets/*`: authored source files.
- `round-2/scenarios/*.json`: exact-money treasury and borrower rules.
- `round-3/scenarios/*`: Phase 6A crisis-scenario fixtures. They define public opening balances, assets, action categories and four public chapter briefs; future attack parameters remain private.
- `round-2/tools/treasury-tools-*.json`: versioned Phase 5B registry containing nine tool definitions, borrower-linked records, evidence metadata, and private document mappings.

Every undecided bundled example is `state: "test"`. Production publishing ignores `draft`, `test`, and `archived` entries.

## Add or edit a question

1. Copy the relevant question JSON, assign a stable UUID/key, and increment `version` for a previously published question.
2. Put participant-safe text in `public`; keep answer keys/rubrics in `private`.
3. Reference dataset keys, never Storage paths.
4. Add the file path to `manifest.json`.
5. Validate and review a dry run.

Never change the identity/checksum of an already published version. Create version 2 and archive/supersede version 1 through publication.

## Add or replace a dataset

1. Add the source file beside a new `.dataset.json` definition.
2. Assign a new dataset UUID, version, and versioned `storage_object`; never reuse a released object path for different bytes.
3. Reference its key from the question.
4. Validate. The publisher computes SHA-256 and size, uploads without overwrite, then creates the database identity.
5. Existing submissions keep their original dataset/version references.

## Change Round 2 configuration

Edit or create a scenario JSON. Treasury, currency, integer/fractional policy, partial-lending policy, loan bounds, reserve, interest metadata, required fields, borrower requests, and Round 3 handoff schema are data—not Python/React constants.

To change the test treasury from 400 G to 600 G, select/copy `treasury-600-test.json`, review its borrowers and rules, assign the approved key/version/UUID, then set only the approved scenario and its dependencies to `published`. No calculation or UI file changes are needed.

Exact calculations are:

- total allocated = sum of configured borrower approvals;
- remaining treasury = configured treasury − total allocated;
- shortfall = configured request − approval;
- utilization = total allocated / treasury, or zero when treasury is zero.

## Validate and dry-run

From `Finquest_backend`:

```powershell
.venv\Scripts\python.exe -m scripts.content
.venv\Scripts\python.exe -m scripts.content --dry-run
```

Validation checks manifest confinement, JSON structure, UUID/key/version uniqueness, all three rounds, references, dataset existence, exact decimal values, borrowers, and financial consistency. A dry run performs no database or Storage writes.

## Publish approved content

1. Apply the Phase 5A migration to an approved target using the existing migration workflow.
2. Change only approved files/dependencies to `state: "published"` and set a new version for replacements.
3. Dry-run and review checksums/actions.
4. Explicitly confirm the configured project:

```powershell
.venv\Scripts\python.exe -m scripts.content --publish --confirm-project-ref YOUR_PROJECT_REF
```

The publisher stages immutable datasets first, verifies existing bytes on retry, writes version/private records transactionally, updates participant-safe round/question rows, and activates scenarios after dependencies exist. Repeating the same checksum/version is idempotent; changed bytes under the same identity fail.

## Interrupted publication and rollback

- A failed database transaction does not activate partial rows.
- A dataset object staged before a failed transaction is harmless and reusable only when its hash matches the approved file.
- Never overwrite/delete a released dataset used historically.
- Roll forward with a corrected new version. To withdraw participant visibility, lock the round and archive the faulty content version in an authorized maintenance transaction after impact review.
- Finalized contracts and Round 3 baselines are immutable and retain their original content version.

## Secrets and private material

Never place Supabase keys, database URLs, passwords, participant PII, hidden attack parameters, or private answer files in `competition-content`, frontend assets, or public Storage. Although `private` JSON is routed to the private database schema, repository source is still visible to developers; highly confidential final material should use the approved private organizer workflow.

## Author Round 2 investigation tools

Use `competition-content/round-2/tools/treasury-tools-test.json` only as a TEST shape reference. Create a new UUID/key/version for approved material and link the toolset to one published Phase 5A `scenario_key`. Never convert fictional test numbers into official content without organizer review.

### Add, remove, or gate a tool

The backend contract requires every stable key exactly once: `veritaserum`, `pensieve`, `griphook`, `marauders-map`, `goblins-balance`, `time-turner`, `wizengamot`, `ministry-audit`, and `snape-clues`. Phase 5C discovers order/status from `/treasury/tools`; it must not hardcode availability.

Set `access_policy.type` to `round_open`, `scheduled` with ISO `release_at`, `organizer_release` with an explicit reviewed boolean, or `receipt` with prerequisite `tool_key`/action. Validation rejects unknown rules, self-dependencies and circular receipt dependencies. Gate an old tool in a new version instead of deleting historical content.

### Configure borrower records

Borrower keys must exist in the referenced scenario. Put only participant-safe facts in `public.tools[].configuration`. Evidence entries require a stable UUID/key, type, subject, title, provenance and verification status. Do not label discrepancies as fraud or place answer keys/future outcomes in public configuration.

### Veritaserum comparisons

Add `comparisons[]` with borrower key and rows containing stable ID, metric, declared/verified values, periods, units and evidence IDs. Units must be listed in top-level `supported_units`. Use `null` when verification is absent; never invent a replacement value.

### Pensieve timeline

Add `histories[]` with borrower, frequency and strictly ordered unique periods. Each period supplies opening balance, named inflows/outflows, debt repayment, reported closing balance and evidence IDs. Runtime derives net flow/expected close and flags contradictions without repairing the source.

### Upload Griphook documents

1. Add safe catalog metadata under Griphook `configuration.documents[]`.
2. Add the same ID under private `document_sources[]` with confined `source_file`, immutable versioned `storage_object`, filename and MIME type.
3. Place the source file below the tool directory. Validation requires exact catalog/source parity.
4. Explicit publication uploads without overwrite to private `finquest-treasury-records`, verifies retry hashes, and records SHA-256/size in versioned safe metadata. Raw paths stay private.

### Add Marauder relationships

Add stable released/unreleased nodes and directed/undirected edges. Every endpoint must exist; IDs and evidence references must be valid. Do not author UI coordinates or hidden totals.

### Define Goblin's Balance metrics

Inputs need stable IDs, labels, supported units, exact verified defaults and `participant_editable`. Metrics may use only `add`, `subtract`, `ratio`, or `minimum`; all input/evidence IDs must resolve. Authored expressions or Python are never evaluated.

### Configure Time-Turner

The service permits 20 team strategies and 2–5 strategy comparisons. Allocation validity always comes from Phase 5A. `future_outcomes_available` remains false; never include defaults, secret attacks, scores or winning allocations.

### Add Wizengamot questions

Add a stable question ID, existing borrower key, authored question/answer, speaker, release flag and evidence IDs. Answers are deterministic transcript snapshots, not chatbot output.

### Configure Ministry Audit

Add stable item ID, title, description, subject, response type, `evidence_required` and release state. Participant responses are assertions, not verified truth or automatic marks.

### Create or release a Snape clue

Add stable clue ID, title/text, optional borrower, `released`, optional ISO UTC `release_at`, and optional approved prerequisite. Locked clue text is filtered by the API. Changed official text requires a new content version.

### Validate and publish Phase 5B content

## Phase 6A Round 3 crisis authoring

`round-3/scenarios/*.json` is versioned competition content. A valid scenario supplies `round_key`, `question_key`, `ruleset_version`, `round2_contract_policy`, an exact-decimal `opening` ledger, permitted action categories, uniquely keyed assets, four public chapter briefs, and an initial chapter key. Do not put solutions, scoring formulas, unreleased events, attack parameters, or judge instructions in `public`; those belong in `private` and are never returned by the participant API.

Keep development material at `state: test`. Publishing requires the Round 3 round and its question to be published in the same approved content release, after the Phase 6A migration has been applied to the intended environment. A published scenario creates a `round3_crisis_scenarios` record; it does not itself open the round or bypass the existing release gate.

Phase 6B Living Vault rules are authored under the scenario's private `gameplay` object so future chapters, events and threats are absent from public version payloads. Define all five station keys, four ordered chapters, bounded graph/resource sizes, explicit financial terms and stable object keys. Validate with `scripts.content --dry-run` and run `scripts.verify_phase6b_puzzles` before any isolated publication. See `PHASE_6_SCENARIO_AUTHORING_GUIDE.md` for the complete contract.

```powershell
cd Finquest_backend
.venv\Scripts\python.exe -m scripts.content --dry-run
.venv\Scripts\python.exe -m pytest -q tests/test_content.py tests/test_treasury_content.py
```

After migrations 6 and 7 are reviewed/applied to the intended target, publish only approved entries:

```powershell
.venv\Scripts\python.exe -m scripts.content --publish --confirm-project-ref YOUR_PROJECT_REF
```

A replacement gets a new content UUID and incremented version. Existing notes, transcripts, strategies and contracts retain original references. Test/draft entries remain validation-only.
