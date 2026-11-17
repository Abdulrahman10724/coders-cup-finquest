# Phase 7 Admin API Contract

All routes are under `/api/v1`, require a verified Supabase bearer token, and return `Cache-Control: no-store`. Admin routes additionally require a row in `private.organizer_roles`.

## Identity and dashboard

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/me` | Verified admin identity and role |
| GET | `/admin/dashboard` | Authoritative team, participant, round and recent-submission metrics |

## Teams and credentials

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/admin/teams` | authenticated staff | Search/status/pagination projection |
| POST | `/admin/teams` | `teams.write` | Creates team, shared Auth identity, mapping and roster; returns password once |
| POST | `/admin/teams/{team_id}/credentials/reset` | `credentials.write` | Rotates to a newly generated password; never retrieves the old value |

Team creation requires exactly one captain in informational roster data. The only authentication account is the shared team account.

## Schedule and round control

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/schedule` | Latest published or draft schedule |
| PUT | `/admin/schedule` | Save a three-round draft totaling exactly 120 minutes |
| POST | `/admin/schedule/{id}/publish?expected_revision=N` | Publish an unchanged draft |
| GET | `/admin/round-control` | Runtime state, allocation, extension and effective deadline |
| POST | `/admin/round-control/{round_id}` | Revision-aware schedule/open/start/pause/resume/lock/close/extend command |
| GET | `/rounds/official-timers` | Participant-safe authoritative clock projection |

Control body:

```json
{
  "action": "pause",
  "expected_revision": 3,
  "reason": "Venue network interruption"
}
```

Extension additionally requires `extension_minutes`. Invalid transitions or stale revisions return `409`; missing release prerequisites return `409` with actionable missing items.

## Review and operations

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/teams/{team_id}/submissions` | Read-only authoritative Round 1/2/3 projection |
| POST | `/admin/announcements` | Publish official in-app announcement |
| GET | `/admin/audit-logs` | Paginated immutable audit history |

## Role summary

- Super Admin: all implemented operations.
- Organizer: team/credential/schedule/round/announcement/review/audit operations.
- Judge: submission review and future assigned evaluation only.
- Support: read-only team and monitoring permission; current route projection is fail-closed for writes.

The API intentionally exposes no generic SQL endpoint, password retrieval endpoint, finalized-submission update endpoint or service-role proxy.
