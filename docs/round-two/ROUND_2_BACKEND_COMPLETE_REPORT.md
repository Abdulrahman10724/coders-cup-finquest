# Round 2 Backend Complete Report

## Status and scope

This report describes the implementation on branch `round2` as of 2026-11-11. The implementation extends the existing FastAPI, PostgreSQL/Supabase, content-publication, authentication, finance, audit, and Round 3 baseline systems. It does not create a second application and does not change Round 1 or Round 3 gameplay.

Local verdict: **implemented and locally verified**. Hosted Supabase migration/application, authenticated browser E2E, multi-team RLS verification, and 60–70-team load testing are **not verified** because no hosted database was changed and no competition content was published during this task.

## Architecture and files

| Area | File | Responsibility |
|---|---|---|
| Authored content | `competition-content/round-2/scenarios/credit-council-v2.json` | Version 2 public scenario, six borrower dossiers, 42 documents, relationship graphs, policy, versioned financial/scoring rules, and private organizer truth |
| Manifest | `competition-content/manifest.json` | Includes the versioned scenario in validation/publication planning |
| Content validation | `Finquest_backend/app/content/loader.py` | Validates six borrowers, 7 documents each, IDs, graph endpoints, evidence links, public/private separation, and scenario/tool version compatibility |
| API routes | `Finquest_backend/app/api/v1/finance.py` | Existing Round 2 router extended with bootstrap, handoff, and release-gated results |
| Schemas | `Finquest_backend/app/schemas/finance.py` | Typed scenario, session, borrower decision, draft, contract, result, and handoff contracts |
| Workflow/repository | `Finquest_backend/app/repositories/finance.py` | Team lookup, release gate, session, draft concurrency, validation, finalization, receipt, audit, results release, and handoff |
| Financial engine | `Finquest_backend/app/round_two/financial_engine.py` | Decimal-only authoritative borrower and portfolio evaluation |
| Compliance | `Finquest_backend/app/round_two/compliance.py` | Private-truth compliance evaluation and stable financial ranking tuple |
| Migration | `Finquest_backend/supabase/migrations/20261111000100_round2_credit_council.sql` | Team sessions, rich drafts, immutable contract detail, private evaluations, RLS, and session immutability |
| Frontend adapter | `Finquest_Frontend/frontend/src/features/round-two/replacement/round-two-api.ts` | Authenticated bootstrap, revision-safe draft save, and finalization calls |
| Frontend contracts | `Finquest_Frontend/frontend/src/features/round-two/replacement/data/contracts.ts` | Public TypeScript DTOs; contains no organizer truth |
| Frontend orchestration | `Finquest_Frontend/frontend/src/features/round-two/replacement/round-two-replacement.tsx` | Hydrates from server, restores the team draft, autosaves serially, follows official timer, and finalizes to a real receipt |

The former participant fixture `replacement/data/scenarioData.ts` was removed. Static participant content now comes from one bootstrap response and is not refetched for hover or animation events.

## Data model

- `competition_content_versions` remains the canonical version/state/checksum record.
- `financial_scenarios` and `financial_borrowers` remain the published finance projections used by existing services.
- `round2_team_sessions` contains one immutable `started_at`/`ends_at` per team and scenario. Refreshing or clearing browser storage cannot reset it.
- `financial_decision_drafts` stores revisioned team decisions, interface state, graph progress, and the authenticated saving user.
- `loan_contracts` stores immutable portfolio totals, the ruleset/content versions, idempotency key, receipt code, participant decisions, and authoritative portfolio evaluation.
- `loan_contract_lines` stores the six immutable decisions and both participant-entered and server-calculated values.
- `private.round2_contract_evaluations` stores compliance and ranking output outside participant-readable public tables.
- `round3_financial_baselines` remains the immutable downstream financial baseline.
- `audit_logs` records finalization.

Existing immutability triggers on contracts, lines, and baselines are reused. The new migration prevents changes to a session's team, scenario, content version, start, or deadline.

## Scenario, dossiers, documents, and relationship map

The v2 content preserves six borrowers and their current frontend financial values. Each borrower has exactly seven documents (42 total): loan petition, financial statement, bank statement, supplier contract, historical record, organization reference, and monthly record. IDs are stable within the authored scenario. Graph nodes and edges are public investigation data; each evidence-backed edge points to a real document and tab. A citation is accepted only when the document belongs to the selected borrower.

Private `organizer_truth` is written only to the private content payload during publication. It is absent from participant DTOs and the frontend bundle.

## Financial evaluation

`financial_engine.py` converts inputs through `Decimal(str(value))`, rejects non-finite numbers, retains unrounded intermediates for decisions, and applies the configured two-decimal `ROUND_HALF_UP` policy only to returned display values. The configured v1 rules implement:

- free cash flow = monthly income − monthly expenses − existing monthly debt;
- maximum payment = FCF × configured burden limit;
- flat interest = principal × annual rate × months / 12;
- repayment and monthly instalment;
- payment burden;
- configured credit-score PD bands and burden adjustments;
- LTV and configured LGD bands, including a no-collateral LGD;
- ECL = principal × adjusted PD × LGD;
- expected interest, processing cost, and expected net profit.

The engine validates one unique decision for each published borrower, whole-Galleon allocations, request caps, rejected/approved consistency, allowed rate step/range, allowed duration, and the 400 G treasury. Client-calculated values are retained as participant work but never trusted for official evaluation.

## Compliance and scoring

Compliance uses server-only organizer truth and records participant assessment correctness separately from financial output. A prohibited financed borrower is a compliance violation. Ranking data is stored as raw, independently reviewable fields: compliance result, expected profit, ECL, and remaining treasury. The configured ordering is compliant first only when organizer policy approval permits it, then higher expected net profit, lower ECL, and higher remaining treasury. Changing this policy requires a new content/rules version; old contracts retain their original versions and stored values.

## Authentication, authorization, and release gates

Every route uses the existing Supabase JWT dependency. Team identity is derived from `team_members` and never accepted from request bodies. Scenario selection requires a published content version and an open, time-valid Round 2 runtime. Draft, contract, session, result, and handoff operations are scoped to that derived team. Participant access to private evaluations is possible only through `/results` after an existing official `results_publications` row is published.

RLS is enabled on the new session table with an own-team policy. Direct participant privileges are read-only; writes run through the trusted backend role and repository validation. Hosted RLS behavior remains to be verified after applying the migration in a non-production environment.

## Draft, timer, and finalization

- Bootstrap starts/resumes the one server session, creates/loads the team draft, and returns an existing contract if already finalized.
- The timer is 2,700 seconds, capped by the competition round deadline, and uses server time.
- Draft saves use an expected revision and an advisory transaction lock. Stale revisions return conflict instead of overwriting team work.
- Browser autosaves are serialized, preventing overlapping client saves.
- Finalization re-locks the team/scenario, rechecks revision/session/content, validates all six sealed decisions, recalculates all money/risk values, writes contract/lines/private evaluation/baseline/audit in one transaction, and finalizes the session.
- Reusing the same idempotency key returns the same contract. A different request cannot edit the sealed draft.

## APIs

All routes use `/api/v1/round-2`:

- `GET /scenario`
- `GET /bootstrap`
- `GET /draft`
- `PUT /draft`
- `POST /finalize`
- `GET /contract`
- `GET /contracts/{contract_id}`
- `GET /handoff`
- `GET /results` (only after official results publication)

See `ROUND_2_API_AND_HANDOFF.md` for contracts and examples.

## Round 3 handoff

`round2-handoff-v1` is read-only and team-scoped. It identifies the immutable Round 2 submission, scenario/rules versions, totals, finalization time, approved/rejected counts, and six borrower lines with amount, rate, duration, instalment, interest, PD, LGD, ECL, and expected net profit. Round 3 gameplay was not modified.

## Verification evidence

Commands executed from their respective project directories:

```powershell
.\.venv\Scripts\python.exe -m scripts.content --dry-run
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m compileall app scripts
npm run typecheck
npx eslint src/features/round-two/replacement tests/round-two-replacement.test.tsx
npm test -- --run
npm run build
npm run lint
```

Results:

- Content dry-run: PASS; v2 selected as `published`, legacy v1 and incompatible toolset are `archived`.
- Backend: **145 passed, 5 skipped**. One skip is the Windows symlink capability check; four are unrelated Docker sandbox integration checks because the pinned runtime image was unavailable.
- Backend compile: PASS.
- Frontend typecheck: PASS.
- Round 2 scoped lint: PASS after correcting the hook dependency.
- Frontend: **10 files / 35 tests passed**.
- Next.js 16.4.2 production build: PASS; `/round-2` is a dynamic route.
- Full frontend lint: FAIL due to three existing out-of-scope errors in `features/execution/execution-console.tsx` and `features/rounds/round-one-workspace.tsx`; no Round 2 lint error remains.

## Known limitations and remaining verification

1. The migration and v2 content were deliberately not applied/published to hosted Supabase.
2. Real authenticated browser save/refresh/finalize/receipt/results was not run against hosted data.
3. Cross-team RLS and simultaneous two-member draft conflicts were not exercised against PostgreSQL.
4. Transaction rollback, DB triggers, and results release were inspected/tested locally at code/contract level but not against hosted PostgreSQL.
5. Representative 60–70-team load testing was not performed; capacity is **NOT VERIFIED**.
6. The UI retains a small `sessionStorage` hint for the last visually opened borrower; it is not an authority for timer, decisions, draft revision, or completion.
7. Full-repository lint remains red for unrelated pre-existing Round 1/execution code and was not changed due to scope restrictions.

## Safe deployment order (not executed)

1. Back up and use an isolated staging project first.
2. Apply migrations through the repository migration command.
3. Run content dry-run and review checksums/publication actions.
4. Publish v2 content with explicit project confirmation.
5. Provision an authorized test team and verify bootstrap → save → refresh → finalize → receipt → handoff.
6. Verify two-team isolation, simultaneous team-member writes, result-release gate, and rollback behavior.
7. Run a representative concurrent load test before competition-day approval.

