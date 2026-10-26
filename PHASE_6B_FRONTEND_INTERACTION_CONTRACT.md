# Phase 6B Frontend Interaction Contract

All requests use Supabase bearer auth. Monetary values are exact strings. Every mutation includes `scenario_id`, `expected_revision`, UUID `idempotency_key`; action plans contain 1–20 strict actions, optional UUID `action_id`, and ordered `depends_on` IDs. Errors: `401` auth, `403` release/station, `409` stale/finalized/idempotency conflict, `422` financial rule, `503` data unavailable.

## Common reads and transitions

- State: `GET /api/v1/round-3/sessions/{scenario_id}/state`
- Station: `GET /api/v1/round-3/sessions/{scenario_id}/stations/{station-id}`
- Preview: `POST /api/v1/round-3/actions/preview`
- Commit: `POST /api/v1/round-3/actions/commit`
- Advance logical turn: `POST /api/v1/round-3/turns/advance`
- Close chapter: `POST /api/v1/round-3/chapters/close`
- History: `GET /api/v1/round-3/sessions/{scenario_id}/history`

Station responses include scenario/content version, chapter, turn, revision, station ID, objects, available actions, constraints, objectives, known events, warnings and financial summary. Locked returns `403`; empty collections are valid arrays. Never infer success from animation—wait for commit receipt/new revision.

## Gold Flow

Interaction: select/drag source, target and channel; enter amount. Action: `route_gold` with `resource_id` channel, `source_id`, `target_id`, `amount`. Objects contain graph nodes, channels, balances, usage and pending transfers. Preview returns flow/fee/settlement effects; commit emits `gold_transfer_committed`; later turn emits `gold_transfer_settled`. Keyboard alternative: dropdowns plus exact amount input.

## Bank Run

Interaction: choose obligation or funding offer. Payment action: `pay_obligation` with obligation `resource_id`, configured vault `source_id`, amount. Funding: `draw_financing` with facility `resource_id`, amount and optional `asset_key`. Objects contain obligations and facilities. Events: `withdrawal_paid`, `funding_drawn`, `financing_maturity_due`. Empty state: no released obligations/facilities.

## Debt Recovery

Interaction: select funded borrower and one available option. Action: `recover_debt` with UUID `borrower_id` and `option_id`. Objects contain only positive inherited exposure, options, decision and scheduled collections. Events: `loan_recovery_scheduled` / `loan_recovery_settled`. Evidence/provenance must link through existing Round 2 borrower/evidence IDs; the game contract does not invent facts.

## Emergency Auction

Interaction: select/drag eligible asset to auction plan. Action: `sell_asset` with `asset_key`. Objects expose value, cost, timing, owner, sold/pledged/encumbered status and pending settlement. Events: `asset_sale_committed`, `asset_proceeds_settled`. Locked reason comes from server validation.

## Vault Defense

Interaction: select resource and sector. Action: `deploy_defense` with defense `resource_id` and sector `target_id`. Objects contain sectors, resource capacity/cost, deployments, currently known threats and resolved results. Events: `defense_deployed`, `threat_released`, `threat_resolved`. Unreleased threat fields never appear. Keyboard alternative: sector/resource lists and preview button.

Domain events contain event ID after commit, source receipt ID, type, object IDs, authorized numeric changes, logical turn and station—not CSS/coordinates. Phase 6C owns layout, focus management, reduced motion and visuals.
