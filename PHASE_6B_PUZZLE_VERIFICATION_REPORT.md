# Phase 6B Puzzle Verification Report

## Result

Local deterministic mechanics: **PASS**. PostgreSQL/authenticated integration: **NOT VERIFIED**. Overall Phase 6B: **PARTIAL**.

## Executed evidence

- Complete backend: `104 passed, 5 skipped, 0 failed`.
- Content dry-run: valid; Round 3 remains test/validate-only.
- Bounded solver: 162 states examined, 144 feasible paths, 144 partial-or-better, 120 distinct financial outcomes, 72 feasible paths for each of two materially different Round 2 baselines, no reference paths exposed.

## Verified exploit rejection

- Channel overcapacity, invalid path/dependency and insufficient source.
- Internal-routing principal creation.
- Duplicate/over obligation payment.
- Cumulative facility overflow and collateral reuse.
- Recovery for unfunded/over-recovered borrower and repeated borrower decision.
- Sale of sold/pledged/encumbered asset and early settlement spending.
- Duplicate/ineligible defense placement and exhausted capacity.
- Unreleased threat detail access.
- Unsupported/extra action fields, stale revision and idempotency mismatch by contract tests.

## Solvability interpretation

The TEST fixture supports materially different funding, recovery, auction and defense choices across low- and high-exposure baselines. Distinct outcomes demonstrate that no single hardcoded sequence is required. This is bounded evidence, not exhaustive optimality proof. Human difficulty, clarity and dominant-strategy assessment remain unplaytested.

## Not verified

- Migration 9 on PostgreSQL and schema rollback.
- Real RLS with two Supabase teams.
- Concurrent channel/facility/defense commits.
- Browser refresh and persistent four-chapter completion.
- Hosted publication/storage and production performance/rate limiting.

These must pass in the isolated verification project before Phase 6C integration is declared ready.
