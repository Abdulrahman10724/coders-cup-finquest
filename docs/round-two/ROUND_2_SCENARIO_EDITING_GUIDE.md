# Round 2 Scenario Editing Guide

## Canonical file

Edit `competition-content/round-2/scenarios/credit-council-v2.json`. Do not restore a frontend fixture and do not edit database rows by hand. The content document has a `public` participant payload and a `private.organizer_truth` payload. Never move private fields into `public`.

## Field map

| Change | JSON location |
|---|---|
| Borrower name/enterprise/role | `public.borrowers[].context.name`, `enterprise`, `role` |
| Loan request | `public.borrowers[].context.declaredPetition.requestedLoan` and the corresponding published borrower projection |
| Income/expenses/debt/credit/collateral | `public.borrowers[].context.declaredPetition.monthlyIncome`, `monthlyExpenses`, `existingDebt`, `creditScore`, `collateralValue` |
| Financial statements | matching item in `context.documents[]` and its structured `content` |
| Bank statements | matching `documents[]` record |
| Supplier contracts | matching `documents[]` record |
| Historical/organization references | matching `documents[]` records and their `crossLinks` |
| Monthly records | `context.monthlyRecords[]` |
| Relationship nodes/edges | `context.relationshipGraph.nodes[]` and `.edges[]` |
| Edge evidence | edge `evidenceDocumentIds[]` and `sourceTabs[]` |
| Published policies | `public.published_policy` and `public.financial_rules` |
| Restricted truth | `private.organizer_truth.<borrower-key>` only |
| Scoring configuration | `public.scoring_policy` |

Keep each borrower `key`/`context.id` stable when editing that borrower. Every document needs a unique stable `id`, type/tab metadata, title, source, date, structured content, and valid cross-links. Each graph edge endpoint must exist, and every evidence ID must be one of that borrower's seven documents.

## Creating a safe new version

1. Copy the v2 JSON to a descriptive new file such as `credit-council-v3.json`.
2. Increment top-level `version`; do not edit and republish an already finalized version.
3. Give changed formulas a new `public.financial_rules.calculation_version` and update `public.ruleset_version`.
4. Set the old item to `archived` only when the new version is ready; set exactly one intended version to `published`.
5. Add the new relative path to `competition-content/manifest.json`.
6. If the content shape changes, add a new schema version and loader validation instead of silently reinterpreting old contracts.
7. Run validation and tests before any publication.

```powershell
cd C:\Users\User\Desktop\coders-cup-finquest\Finquest_backend
.\.venv\Scripts\python.exe -m scripts.content --dry-run
.\.venv\Scripts\python.exe -m pytest tests\test_content.py tests\test_round2_credit_council.py -q
```

The dry-run must report `"valid": true`; inspect every checksum and action. It performs no database write.

## Publication (manual, controlled operation)

Apply the matching migration to an isolated environment first, then publish only after reviewing the dry-run:

```powershell
.\.venv\Scripts\python.exe -m scripts.migrate --apply
.\.venv\Scripts\python.exe -m scripts.content --publish --confirm-project-ref YOUR_STAGING_PROJECT_REF
```

These commands were **not** executed by this implementation task. Do not use a production project until backup, staging verification, and explicit approval are complete. Existing finalized contracts remain tied to their stored `content_version_id` and `ruleset_version`; never rewrite them after a content edit.

## Required invariants

- Exactly six borrowers for the current UI version.
- Exactly seven documents each and 42 globally unique document IDs.
- Unique borrower and graph node IDs.
- No broken cross-links, graph endpoints, evidence IDs, tabs, or organizations.
- Treasury and borrower projections agree with the public payload.
- Organizer truth covers all six borrowers and never appears in public JSON serializers or frontend code.
- Only one compatible published scenario version is active.

