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
- `round-3/scenarios/*`: placeholders only; Phase 5A does not implement crisis calculations.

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
