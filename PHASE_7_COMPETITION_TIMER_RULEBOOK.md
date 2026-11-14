# Phase 7 Competition Timer Rulebook

## Clock model

The official clock is a server/PostgreSQL record. A browser countdown is only a view.

1. `competition_schedules` contains a versioned draft or published 120-minute allocation.
2. `competition_schedule_rounds` assigns minutes to each of the three rounds.
3. `round_runtime_controls` contains the explicit runtime state and revision.
4. `round_timer_events` is the immutable command history.

Effective deadline is:

`started_at + allocated duration + accumulated paused duration + extensions`

## States and transitions

- `locked` → `scheduled`, `open`, or `start`.
- `scheduled` → `open`, `start`, or `lock`.
- `open` → `pause`, `extend`, `lock`, or `close`.
- `paused` → `resume`, `extend`, `lock`, or `close`.
- `closed` is terminal in the current API.

Every command includes the last observed revision. A stale command returns `409`, preventing two administrators from silently overwriting one another.

## Pause semantics

Pause records server time and freezes the participant projection. New Round 1 draft/finalization/execution, Round 2 scenario mutations and Round 3 gameplay access are rejected while paused. Existing drafts and committed records remain unchanged. Resume adds the paused interval to accumulated pause seconds.

## Extensions

Extensions add time to the effective deadline and never reduce another round's allocation. They require a reason and are audited. The effective competition duration may therefore exceed the original 120-minute plan.

## Safety

- Release is refused without published schedule, challenge and versioned content.
- Refresh, logout and server restart do not reset time.
- Timezone display is client-local; stored timestamps are UTC.
- The Round 3 logical crisis turn is separate from this clock.
- Per-team exceptions are not implemented in this release and must not be simulated with a global extension.
