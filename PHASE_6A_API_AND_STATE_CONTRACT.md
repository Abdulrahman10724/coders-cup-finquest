# Phase 6A API and State Contract

All endpoints require the existing Bearer/Supabase participant authentication.

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/round-3/scenario` | Released, currently-open public crisis scenario |
| `POST /api/v1/round-3/sessions/{scenario_id}/initialize` | Creates/returns the team's session from its finalized Round 2 baseline |
| `GET /api/v1/round-3/sessions/{scenario_id}/state` | Canonical financial state and released public chapter content |
| `POST /api/v1/round-3/actions/preview` | Validates an action plan without persistence |
| `POST /api/v1/round-3/actions/commit` | Atomically persists an action plan; body needs `expected_revision` and UUID `idempotency_key` |
| `GET /api/v1/round-3/sessions/{scenario_id}/history` | Team-owned immutable action receipt history |

The canonical state carries original Round 2 treasury, unrestricted, restricted and committed liquidity, withdrawal obligations, inherited borrower exposure, asset/liability status, pending settlements, collateral commitments, financing obligation and released event keys. Source contract/content/ruleset identities are returned with state. `available_liquidity` is derived server-side and monetary values are serialized exactly. A stale `expected_revision`, finalized session, incompatible source version, or reused idempotency key with a different request returns `409`; rule violations return `422`; lack of a finalized Round 2 contract or a released round returns `403`. Scenario responses contain only the released current chapter and released events.
