# Application Structure

This file separates the suggested frontend and backend layout from the
gameplay plan. Folder and file names may change; responsibilities should
remain clear.

## Frontend --- Next.js + React

``` text
frontend/
├── app/
│   ├── page.tsx                  # Team join / entry
│   ├── game/page.tsx             # Participant game
│   ├── organizer/page.tsx        # Protected organizer console
│   └── results/page.tsx          # Results and leaderboard
├── components/
│   ├── cinematic/
│   │   ├── OpeningScene.tsx
│   │   ├── VideoScene.tsx
│   │   ├── DialogueScene.tsx
│   │   ├── SceneTransition.tsx
│   │   └── NinthBellScene.tsx
│   ├── shell/
│   │   ├── MissionControlLayout.tsx
│   │   ├── TopBar.tsx
│   │   ├── Timer.tsx
│   │   ├── StoryLog.tsx
│   │   └── MissionPanel.tsx
│   ├── world-map/
│   │   ├── UndergroundMap.tsx
│   │   ├── MapNode.tsx
│   │   ├── MapEdge.tsx
│   │   └── EvidenceDrawer.tsx
│   ├── investigation/
│   │   ├── DatasetExplorer.tsx
│   │   ├── DataTable.tsx
│   │   ├── FilterBar.tsx
│   │   ├── EvidenceTable.tsx
│   │   ├── RelationshipGraph.tsx
│   │   └── SubmissionPanel.tsx
│   ├── bank/
│   │   ├── BankStatusPanel.tsx
│   │   ├── LiquidityGauge.tsx
│   │   ├── CapitalIndicator.tsx
│   │   ├── DecisionPanel.tsx
│   │   └── StateComparison.tsx
│   └── results/
│       ├── ScoreBreakdown.tsx
│       └── Leaderboard.tsx
└── lib/
    ├── api-client.ts
    ├── session.ts
    ├── game-types.ts
    ├── event-handlers.ts
    └── animation-presets.ts
```

### Frontend responsibilities

-   Render screens from backend state.
-   Provide dataset, evidence, graph, map, decision, submission, and
    results interfaces.
-   Play animations only after receiving confirmed backend events.
-   Restore state after refresh/reconnect.
-   Never contain authoritative scoring logic, hidden answer keys, or
    hidden fraud labels.

## Backend --- Python + FastAPI

``` text
backend/
└── app/
    ├── main.py
    ├── api/
    │   ├── auth.py
    │   ├── teams.py
    │   ├── event.py
    │   ├── rounds.py
    │   ├── datasets.py
    │   ├── submissions.py
    │   ├── actions.py
    │   ├── clues.py
    │   ├── results.py
    │   └── organizer.py
    ├── engine/
    │   ├── round_controller.py
    │   ├── submission_validator.py
    │   ├── scoring_engine.py
    │   ├── financial_simulator.py
    │   ├── fraud_rules.py
    │   ├── clue_engine.py
    │   ├── story_event_engine.py
    │   └── final_settlement.py
    ├── models/
    │   ├── team.py
    │   ├── event.py
    │   ├── round.py
    │   ├── submission.py
    │   ├── team_state.py
    │   ├── team_action.py
    │   ├── clue.py
    │   ├── score.py
    │   └── audit_event.py
    ├── schemas/
    │   ├── team.py
    │   ├── round.py
    │   ├── submission.py
    │   ├── action.py
    │   └── result.py
    ├── database/
    │   ├── connection.py
    │   └── migrations/
    └── content/
        ├── rounds/
        ├── scoring_rules/
        └── datasets/
```

### Backend responsibilities

-   Authenticate teams and enforce team boundaries.
-   Control round status and server-authoritative deadlines.
-   Validate submissions and financial actions.
-   Calculate deterministic scores and simulation changes.
-   Unlock clues and story events from defined conditions.
-   Persist results and audit important actions.
-   Make retries safe using idempotency keys or unique request
    identifiers.
-   Return structured errors for invalid sessions, closed rounds,
    malformed submissions, unaffordable actions, duplicates, and service
    failures.

## Database --- PostgreSQL

The database is relational. Use SQLAlchemy or SQLModel consistently with
FastAPI. Keep detailed logical tables and constraints in
`database-schema.md`.

### Main data groups

-   **Event control:** events, rounds.
-   **Access:** teams, team sessions.
-   **Game state:** team game states, actions, submissions.
-   **Story progression:** clues, team clues, story events, team story
    events.
-   **Judging:** scores, audit events.

### Connection flow

``` text
Next.js / React
      |
      | HTTP API requests
      v
Python / FastAPI
      |
      | validated reads and writes
      v
PostgreSQL
```

The frontend must not connect directly to privileged database
credentials. If Supabase is used, keep the service-role key server-side
and ensure teams cannot read another team's data.
