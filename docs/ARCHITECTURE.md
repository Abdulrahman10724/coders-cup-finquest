# FinQuest architecture

## Boundaries
The existing Next.js App Router application stays in `Finquest_Frontend/frontend`.
FastAPI lives separately in `Finquest_backend`. SQL migrations and development
seed data live in `Finquest_backend/supabase`. Supabase PostgreSQL holds competition records;
immutable banking datasets remain files in private Storage buckets.

Browser → Next.js UI → FastAPI `/api/v1` → Supabase PostgreSQL / Storage.
Later: FastAPI → durable execution queue → isolated Python worker → bounded
stdout/stderr/artifacts. The API process must never execute participant code.

Phase 2 is intentionally public and independent of database availability. `/`
introduces the competition; `/story` presents six chapters. Beginning or skipping
the introduction opens an honest, accessible briefing-complete dialog. It does
not authenticate a team, unlock a round, create a submission, or imply a working
dashboard. The real authenticated route replaces this handoff in phase 3.

## Frontend structure
- `src/app`: route metadata, server-rendered landing, story route, fallbacks.
- `src/components/ui`: accessible Button and Dialog primitives (shadcn patterns).
- `src/components`: brand, vault background, site header, reusable visual language.
- `src/features/story`: scene content and isolated client-side player state.
- `src/lib`: class-name helper and validated public environment configuration.
- `src/types`: versioned API contracts; no privileged database models in bundles.

The landing stays server rendered. Only the story player and dialogs need client
state. No Monaco, charting, Supabase client or GSAP is installed before use.
Locally hosted Cinzel and Inter avoid runtime font services. The original vault
art is an optimized local WebP; CSS remains a usable fallback if imagery fails.

## Backend structure
`app/core` owns settings and consistent errors; `app/api` owns versioned routes;
`app/schemas` owns public Pydantic contracts. `services`, `evaluation`,
`simulation`, and `execution` are documented future boundaries, not fake engines.
The health endpoint verifies the API process only, not the database or runner.
OpenAPI is available locally; interactive API documentation is off in production.

## Security and persistence design
- Future FastAPI auth verifies Supabase JWT signatures/issuer/audience and loads
  membership/organizer roles server-side. Never accept a client-supplied role.
- `private.organizer_roles` is assigned only by an authorized database operator.
  Security-definer membership helpers use an empty search path and explicit names.
- Exposed tables have RLS, explicit read grants, and no participant write grants.
  Later mutations require carefully reviewed transactional server endpoints.
- Team-owned data has team-scoped SELECT policies. Answer keys, judge reviews,
  scoring internals and audit trails are not visible to participants.
- Public challenge configuration must contain only participant-safe instructions.
  Answer keys and grading configuration belong in `private.challenge_secrets`.
- Future financial changes lock team state, check version and deadline, write an
  append-only decision, and update simulation state in one transaction.
- Idempotency keys and unique submission versions protect official submissions.
- Dataset file paths are unique and immutable; all private downloads require
  authorized access. Storage path prefixes alone never grant access.
- Application errors must not echo tokens, SQL, request bodies or credentials.

## Implementation choices
No competition rubric, deadline, hint penalty, financial consequence or final
dataset is invented in this phase. Rounds are seeded locked. No users/passwords
are seeded. Story completion is presentation state only, stored in memory; reload
starts a fresh introduction. Autoplay is optional and pauses on hidden tabs;
reduced-motion users receive static scenes and manual navigation.

## Visual foundation
Base #0B0D10; surface #15191D; gold #D4AF37; soft gold #C8A96B;
parchment #E8DCC2; text #F5F1E8 / #B8B1A5; emerald #355E52; crimson #7A1F1F.
Cinzel carries the bank identity; Inter carries controls and readable narrative.
The composition pairs left-aligned editorial type with the massive vault at
right. The three rounds are a true sequence, shown as three numbered chapters.
Only the story's changes animate, using opacity/transform. No particle engine,
WebGL, video, background audio or continuous rendering loop is used.

The UI skill search returned generic banking/minimalist recommendations; its
contrast, focus and motion guidance is applicable, but its visual palette is
overridden by the explicitly approved project specification.
