# Round 2 Dossier, Investigation Question Bank and Scoring Implementation Report

## Executive status

The Round 2 v3 implementation is complete in code and passes the local backend and frontend regression suites. It contains six canonical borrowers, 42 dossier documents, 36 persisted investigation questions, private benchmark data, the new 40/40/20 scoring engine, compliance penalties, participant-safe result serialization, and the existing Round 3 contract handoff.

Production activation is intentionally **BLOCKED PENDING ORGANIZER APPROVAL**. The organizer master describes Rowan Thistle and Lyra Pendrake as historical-clue cases, while the existing private authoritative truth marks both as prohibited. The implementation preserves the existing private truth, applies the required effective-target-zero rule, and keeps scenario v3 in `test` state. The currently published v2 behavior is therefore not replaced accidentally.

## Implemented content

Source: `competition-content/round-2/scenarios/credit-council-v2.json` (scenario version 3, state `test`).

- Six borrowers with stable public borrower and application identifiers.
- 42 dossier documents: seven per borrower.
- 36 investigation questions: six per borrower.
- Supported question types: numeric, single select, evidence reference, and short text.
- Question validation metadata and dossier evidence references.
- Public treasury policy: 600 G opening treasury, 400 G maximum lending, and 200 G retained reserve.
- Financial ceiling: monthly debt-service burden must not exceed 40%.
- Private organizer benchmarks for amount, interest rate, and tenure.
- Private organizer truth remains server-only.
- Existing borrower financial profiles, relationship evidence, documents, and Round 3 handoff fields remain intact.

Canonical identifiers:

| Borrower | Borrower ID | Application ID |
|---|---|---|
| Elara Voss | `ELARA-01` | `GRC-EL-110` |
| Rowan Thistle | `ROWAN-02` | `GRC-RT-140` |
| Mira Selwyn | `MIRA-03` | `GRC-MS-095` |
| Cassian Vale | `CASSIAN-04` | `GRC-CV-120` |
| Lyra Pendrake | `LYRA-05` | `GRC-LP-085` |
| Dorian Black | `DORIAN-06` | `GRC-DB-100` |

## Frontend implementation

The existing Round 2 replacement UI now includes a Questions tab and an investigation-question screen. Answers are stored inside each borrower's existing `game_state` record and therefore use the existing revisioned backend draft/autosave mechanism. Numeric ranges, select choices, text lengths, evidence references, progress, and dossier navigation are represented in the UI.

The frontend contract makes the v3 question bank optional. This preserves runtime compatibility with the currently published v2 scenario until the organizer approves and publishes v3.

Primary files:

- `Finquest_Frontend/frontend/src/features/round-two/replacement/components/InvestigationQuestionsScreen.tsx`
- `Finquest_Frontend/frontend/src/features/round-two/replacement/components/TopBar.tsx`
- `Finquest_Frontend/frontend/src/features/round-two/replacement/data/contracts.ts`
- `Finquest_Frontend/frontend/src/features/round-two/replacement/types/gameState.ts`
- `Finquest_Frontend/frontend/src/features/round-two/replacement/round-two-replacement.tsx`

## Backend validation and persistence

Content loading now verifies:

- exactly six canonical borrowers;
- exactly 42 documents and 36 questions;
- exactly six questions per borrower;
- unique question IDs and valid answer types;
- valid document references;
- valid private benchmark records;
- benchmark amounts within each borrower's request;
- no private truth or benchmark leakage into public content.

Draft saving validates question ownership and answer structure. Cross-borrower or unknown question IDs, invalid choices, out-of-range numeric answers, and excessive text are rejected. Existing optimistic revision conflict behavior remains unchanged.

Finalization additionally rejects an approved contract that exceeds the authoritative 40% debt-service ceiling. Final contracts remain immutable and continue to feed Round 3 using actual finalized allocations.

## Scoring model

Scoring version: `round2-40-40-20-benchmark-v1`.

| Component | Maximum |
|---|---:|
| Benchmark accuracy | 40 |
| Expected net profit | 40 |
| Compliance classification | 20 |
| Prohibited-financing penalty | -10 per funded prohibited borrower |
| Final score | clamped to 0–100 |

Benchmark points are divided equally across the six borrowers using full internal precision. Positive targets use linear proximity. A zero effective target uses request-normalized distance. When private organizer truth marks a borrower prohibited, the effective allocation target is forced to zero regardless of the authored benchmark amount.

Participant result payloads expose only approved aggregate scoring information after result release. Private targets, per-borrower benchmark points, and authoritative prohibited truth are removed. Admin reconciliation uses the same versioned calculation and stored private evaluation.

## Organizer conflict and fairness finding

The unresolved Rowan/Lyra truth conflict materially affects the achievable score. In the deterministic 70-team simulation:

- best score across curated and simulated cases: 76.40;
- simulated-team range: 4.63–56.22;
- simulated-team mean: 31.68;
- simulated-team median: 31.16;
- best compliant and financially eligible observed score: 40.00;
- maximum observed compliant and financially eligible expected profit: 0.70;
- compliant 40-point profit target observed: no;
- perfect 100 observed: no.

These are deterministic test observations, not a mathematical proof of the global optimum. They are nevertheless a strong indication that the current private truth and benchmark/economic inputs conflict and make the intended score range unrealistic. The organizer must resolve Rowan and Lyra and then rerun the fairness matrix before production activation.

## Verification evidence

Backend focused regression:

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_content.py tests/test_round2_scoring.py tests/test_round2_credit_council.py tests/test_finance_repository.py -q --basetemp .pytest-tmp-round2-final -p no:cacheprovider
```

Result: **70 passed**.

Full backend suite:

```powershell
.\.venv\Scripts\python.exe -m pytest -q --basetemp .pytest-tmp-round2-full -p no:cacheprovider
```

Result: **263 passed, 5 skipped**, with one third-party Starlette/httpx deprecation warning.

Dossier/content verification:

```powershell
.\.venv\Scripts\python.exe -m scripts.validate_round2_dossier
.\.venv\Scripts\python.exe -m scripts.content --dry-run
```

Result: valid; 6 borrowers, 42 documents, 36 questions, all monthly debt-service checks reconciled. Scenario v3 is validate-only because it remains in `test` state.

Fairness matrix:

```powershell
.\.venv\Scripts\python.exe -m scripts.round2_fairness_matrix
```

Result: completed successfully with 145 total cases, including 70 deterministic teams and persistence/retry probes.

Frontend:

```powershell
npm run typecheck
npm test -- --run
npm run build
```

Results: typecheck passed; **57 tests passed**; Next.js production build passed. Targeted ESLint for all modified Round 2 files passed. The repository-wide lint command still reports 73 pre-existing issues (29 errors and 44 warnings) in unrelated admin, authentication, Round 1, and Round 3 code.

## Security and compatibility

- Private truth and benchmark fields remain in private content only.
- Public result serialization does not reveal benchmark targets or borrower-level correctness.
- Existing authentication, team ownership, revision checks, idempotent finalization, immutable final contracts, and Round 3 handoff are retained.
- No database migration was required because answers remain in the existing revisioned JSON game state and private evaluation remains in existing JSON scoring records.
- No Supabase data was changed, no content was published, and no deployment was performed.

## Required production steps

1. Organizer reviews and resolves the Rowan Thistle and Lyra Pendrake authoritative-truth conflict.
2. Update only the approved private truth/benchmark content, bump the scenario version if the already-reviewed v3 bytes change, and rerun the dossier validator, full tests, and fairness matrix.
3. Confirm that compliant teams can realistically reach the intended profit and total-score ranges.
4. Change the approved scenario version from `test` to `published`.
5. Run a dry-run against an isolated development Supabase project.
6. Publish with `scripts.content --publish --confirm-project-ref <development-project-ref>` and perform authenticated team-isolation and finalization E2E testing.
7. Deploy backend and frontend together, because the v3 public contract and scoring engine are version-coupled.
8. Preserve existing v2 records and scores; do not retroactively recalculate them with the v3 scoring version.

## Final verdict

**IMPLEMENTATION COMPLETE LOCALLY; NOT READY FOR PRODUCTION ACTIVATION.**

The code, tests, validation, persistence, privacy controls, and documentation are complete. Production readiness is blocked by the explicit organizer-source conflict and the resulting fairness evidence, plus the absence of hosted authenticated Supabase E2E verification.
