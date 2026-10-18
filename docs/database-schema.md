# Database Schema --- PostgreSQL

This is the logical schema for the first version. Confirm exact data
types, indexes, and migrations during implementation.

## Tables

### `events`

Stores event configuration. - `id` - `name` - `status` --- draft, ready,
live, paused, completed - `starts_at` - `ends_at` - `active_round_id` -
`config_json` --- non-secret event settings

### `teams`

Stores participating teams. - `id` - `team_code_hash` - `team_name` -
`status` - `created_at` - `last_seen_at`

Do not log raw team codes.

### `team_sessions`

Stores authenticated team sessions. - `id` - `team_id` → `teams.id` -
`token_hash` - `created_at` - `expires_at` - `revoked_at`

### `rounds`

Stores the three game rounds. - `id` - `event_id` → `events.id` -
`round_number` - `slug` - `title` - `status` - `starts_at` - `ends_at` -
`config_json`

### `team_game_states`

Stores each team's current state for an event. - `id` - `team_id` →
`teams.id` - `event_id` → `events.id` - `current_round_id` →
`rounds.id` - `state_version` - `bank_state_json` - `updated_at`

Use typed columns for important financial values where practical; use
JSON for flexible metadata, not as a substitute for validation.

### `submissions`

Stores round answers and findings. - `id` - `team_id` → `teams.id` -
`round_id` → `rounds.id` - `submission_type` - `payload_json` -
`status` - `score_awarded` - `feedback_json` - `submitted_at` -
`evaluated_at` - `idempotency_key`

### `team_actions`

Stores financial actions taken by a team. - `id` - `team_id` →
`teams.id` - `round_id` → `rounds.id` - `action_type` - `payload_json` -
`cost` - `result_json` - `created_at` - `idempotency_key`

### `clues`

Defines available clues and unlock requirements. - `id` - `slug` -
`title` - `content` - `prerequisites_json` or normalized prerequisite
relations - `map_node_id`

### `team_clues`

Records clues unlocked by each team. - `id` - `team_id` → `teams.id` -
`clue_id` → `clues.id` - `unlocked_by_event_id` - `unlocked_at`

Add a unique constraint on `(team_id, clue_id)`.

### `story_events`

Catalogues approved story events. - `id` - `slug` - `title` -
`content_key` - `trigger_rule` - `event_type`

Never send secret answer keys to the participant browser.

### `team_story_events`

Records story events delivered to a team. - `id` - `team_id` →
`teams.id` - `story_event_id` → `story_events.id` - `payload_json` -
`created_at`

### `scores`

Stores round and overall scoring. - `id` - `team_id` → `teams.id` -
`round_id` → `rounds.id` --- nullable for overall score - `category` -
`points` - `details_json` - `calculated_at`

### `audit_events`

Records important team, organizer, and system operations. - `id` -
`actor_type` --- team, organizer, system - `actor_id` - `event_type` -
`payload_json` - `created_at`

Do not store passwords, session tokens, or unnecessary personal
information in audit payloads.

## Integrity and security rules

-   Use foreign keys for team, event, and round relationships.
-   Enforce unique team codes and unique `(team_id, clue_id)` pairs.
-   Enforce idempotency keys within the appropriate action/submission
    scope.
-   Write submission, score, clue, and game-state changes in a
    consistent transaction.
-   Keep migrations and development seed data in version control.
-   Provide a test-only reset script and a separate, confirmed
    event-reset process with backup.
-   Derive team access from the authenticated session; never trust a
    client-supplied `team_id` alone.
-   Keep database credentials server-side. If using Supabase, never
    expose the service-role key in client code.
