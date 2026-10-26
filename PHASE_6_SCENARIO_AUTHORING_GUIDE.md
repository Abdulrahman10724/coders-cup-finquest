# Phase 6 Scenario Authoring Guide

Author Phase 6 in a new version of `competition-content/round-3/scenarios/`. Keep unapproved material `test`. Never edit a previously published version; use a new UUID and incremented version.

## Public versus private

Public content contains opening/released information, ruleset identity and redacted chapter stubs. Put all future chapters, events, station rules, threats and difficulty fixtures under `private.gameplay`. The publisher merges private gameplay only into the server-only crisis scenario record; the participant content API receives redacted current objects.

## Required gameplay structure

- `assets`: unique key, owner, book/sale value, cost, collateral eligibility, encumbrance, settlement turns.
- `stations.gold_flow`: unique nodes and directed channels with valid endpoints, non-negative capacity/fees and bounded delays.
- `stations.bank_run`: payment node, obligations and facilities with cumulative limits, fees, maturity and collateral terms.
- `stations.debt_recovery`: proceeds/cost nodes and UUID-keyed rules for actual Round 2 borrowers.
- `stations.emergency_auction`: eligible asset keys and proceeds node.
- `stations.vault_defense`: payment node, sectors and capacity-bounded eligible resources.
- `chapters`: exactly four unique keys in order, station access and measurable objectives.
- `events`: unique threats with release turn before resolve turn, valid sector/defense references and non-negative loss.

No authored formula or executable expression is accepted. Use explicit rule fields only.

## Difficulty workflow

1. Validate references and financial values with `python -m scripts.content --dry-run`.
2. Run `python -m scripts.verify_phase6b_puzzles`.
3. Require feasible paths for both low-reserve/high-exposure and high-reserve/lower-exposure baselines.
4. Confirm multiple distinct outcomes, meaningful bottlenecks and no free-money loop.
5. Human-playtest instructions, disclosures and partial outcomes.
6. Publish only to an isolated environment first; run authenticated DB tests; obtain organizer approval before production.

Do not expose solver paths, private thresholds or future threats through participant APIs or frontend bundles.
