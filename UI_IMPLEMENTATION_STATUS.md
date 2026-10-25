# FinQuest UI Implementation Status

**Updated:** 2026-10-26
**Frontend:** `Finquest_Frontend/frontend`
**Excluded:** unrelated visualization directory

## Status meanings

- **Unified design:** consumes the centralized Gringotts palette and current layout language.
- **Functional:** performs meaningful local or server behavior; the integration column identifies its authority.
- **Boundary:** deliberately communicates that a later backend capability does not exist.
- **Redirect:** preserves an old URL while sending users to one canonical route.

## Route inventory

| Page / feature | Route | Main implementation | Design status | Interaction and backend status | Remaining limits |
|---|---|---|---|---|---|
| Landing | `/` | `src/app/page.tsx` | Unified public design | Public navigation and login CTA | Informational only |
| Briefing | `/briefing` | `src/app/briefing/page.tsx` | Unified public design | Competition overview; entry through login | Public copy is static by design |
| Login | `/login` | `src/app/login/page.tsx`, `src/features/auth/login-form.tsx` | Unified credential design | Real Supabase password auth; successful credential sign-in enters `/welcome`; an existing server-verified session enters `/dashboard` | No recovery route |
| Welcome | `/welcome` | route page + `features/auth/welcome-transition.tsx` | Short cinematic transition | Protected; one guarded timer, automatic dashboard navigation, Skip, refresh continuation, and reduced-motion path; does not control authentication | Browser timing still needs visual QA |
| Legacy story alias | `/story` | `src/app/(participant)/story/page.tsx` | Protected redirect | Redirects to `/dashboard`; no duplicate onboarding controller | Retained only for old links |
| Dashboard | `/dashboard` | route page + `features/dashboard/*` | Minimal authenticated command view | `/me`, `/rounds`, active `/rounds/{id}`, `/submissions`, `/story-events`, and read receipts; locked titles are concealed | No aggregate finance/simulation API |
| Round cinematic | `/rounds/[id]/cinematic` | route page + `round-cinematic.tsx`, `RoundVisualStory.tsx`, `score.ts` | Full-screen eight-scene cinematic | Calls `/rounds/{id}` before playback; deterministic Next/Back/Replay/Skip/auto-exit; routes to the matching workspace | Browser audio autoplay policy still needs manual verification |
| Round register | `/rounds` | `src/app/(participant)/rounds/page.tsx` | Unified authenticated design | Real list, timing, status, and submission counts from `/rounds` | Completion remains challenge-submission based |
| Round detail | `/rounds/[id]` | `src/app/(participant)/rounds/[id]/page.tsx` | Unified authenticated design | Real release gate and challenges from `/rounds/{id}` | Generic view |
| Round 1 command | `/round-1` | route page + `features/rounds/round-one-workspace.tsx`, `features/execution/*` | IDE-style unified round design | Official challenge/dataset data, Monaco Python editor, real execution queue/poll/cancel/history/results/artifacts, persisted code and notes, evidence upload, and revision-safe draft save | Unit/build verified; successful browser-to-Docker execution is not yet operationally verified; finalization remains a separate challenge action |
| Round 2 boundary | `/round-2` | `src/app/(participant)/round-2/page.tsx`, `features/rounds/round-boundary.tsx` | Unified round design | Uses official state/detail and challenge links | Simulation and decisions are explicit future boundaries |
| Round 3 boundary | `/round-3` | Same boundary component | Unified round design | Uses official state/detail and challenge links | Crisis simulation is not implemented |
| Challenge register | `/challenges` | `src/app/(participant)/challenges/page.tsx` | Unified authenticated design | Real `/challenges` list and states | No organizer filters |
| Challenge and response | `/challenges/[id]` | challenge page + `SubmissionWorkbench` | Unified authenticated design | Real challenge, draft, evidence upload, and finalization APIs | No execution/evaluation feedback |
| Dataset explorer | `/datasets` | `src/app/(participant)/datasets/page.tsx` | Unified authenticated design | Real list, private CSV preview, and signed download | Search applies to the loaded preview page |
| Submission ledger | `/submissions` | `src/app/(participant)/submissions/page.tsx` | Unified authenticated design | Real team drafts and finalized versions | No evidence retrieval/review detail |
| Story messages | `/messages` | `src/app/(participant)/messages/page.tsx` | Unified authenticated design | Real released events and read receipts | Uses polling rather than realtime |
| Team information | `/team` | `src/app/(participant)/team/page.tsx` | Unified authenticated design | Real profile/team/member data | Read-only |
| Participant shell | protected routes | `layout.tsx`, `CompetitionProvider`, `CompetitionShell` | Unified restricted workspace shell | Server auth gate, initial API load, polling, sign-out; primary rail contains active Round, Dataset Explorer, and Submissions plus compact Dashboard utility | Desktop-first |
| Dashboard preview alias | `/dashboard-preview` | redirect page | Redirect | Redirects to `/dashboard` | No duplicate mock screen |
| Submission preview alias | `/submissions-preview` | redirect page | Redirect | Redirects to `/submissions` | No duplicate mock screen |
| Leaderboard alias | `/leaderboard` | redirect page | Redirect | Redirects to dashboard | Real leaderboard backend/UI is missing |
| Transition alias | `/transition/round-2` | redirect page | Redirect | Redirects to `/round-2` | Transition is represented by backend round state |
| Not found / global error | framework fallback | `not-found.tsx`, `error.tsx` | Unified token system | Return/retry behavior | Could receive more route-specific recovery copy |

## A. Pages using the new design

All active public and participant routes now use the centralized palette and current Gringotts language:

- `/`, `/briefing`, and `/login`
- `/welcome`, `/dashboard`, and `/rounds/[id]/cinematic`
- `/rounds`, `/rounds/[id]`, `/round-1`, `/round-2`, and `/round-3`; `/story` is now an alias redirect
- `/challenges`, `/challenges/[id]`, `/datasets`, `/submissions`, `/messages`, and `/team`
- Global error and not-found surfaces consume the same tokens

The redesign keeps useful dossier, ledger, parchment, and seal components while normalizing their colors, typography, shell, and routing.

## B. Pages still using the old design

None of the active application routes retain the former palette or competing sidebar. The mock Round 1 implementation was replaced by a backend-connected workspace that preserves its IDE visual direction.

## C. Partially redesigned pages

No active route intentionally mixes two design systems. Round 2 and Round 3 are complete visual boundary screens but remain **functionally partial** because their planned decision/simulation services do not exist. Round 1 now includes the Phase 4B execution workbench, but the real browser-to-Docker path remains operationally unverified.

## D. Missing UI screens

- Organizer/admin management for users, teams, rounds, challenges, datasets, story events, clues, and releases.
- Judge queue, evaluation detail, feedback, and score release.
- Automated evaluation feedback and scored test results after an execution or final submission.
- Persisted Round 2/3 decision entry, simulation outcome, and replay/history.
- API-backed leaderboard and released score detail.
- Clue inventory and release surfaces.
- Submission evidence retrieval and evaluator feedback detail.
- Password recovery.
- Fully adapted mobile competition workspace.

## E. UI/UX improvements remaining

1. Run the full fresh-login → Welcome → dashboard → returning-login browser journey against hosted Supabase in genuinely separate browser profiles.
2. Restart the current API/worker and pass the authenticated execution and browser verification probes before declaring the runner production-ready.
3. Build deterministic Round 2/3 services before adding interactive financial decisions.
4. Add organizer, judge, leaderboard, clue, and feedback screens only with authoritative APIs.
5. Perform visual regression review at 1366, 1440, and 1920 px once browser automation is available.
6. Complete mobile navigation and dense workspace behavior.
7. Audit remaining cinematic artwork colors and source-encoding artifacts.
8. Add route-change focus management and broaden authenticated integration tests.

## F. Current design system

- Backgrounds: `#090C10`, `#0D1117`, `#0A0D12`.
- Panels: `#0E131A`, `#11161D`, `#161C24`, `#18202B`, `#1F2733`.
- Gold: `#C9A24A`; highlight: `#EBCF86`; dim: `#9C7C34`.
- Text: `#F0EDE6`, `#EADFC4`, `#A99F88`, `#7B8794`.
- States: `#D64545` danger, `#D97706` warning, `#55C57A` success.
- Type: Cinzel display, Spectral body, Marcellus SC labels, JetBrains Mono evidence/data.
- Layout: one `CompetitionShell`, dark bordered panels, restrained document motifs, 4/8-derived spacing.
- Motion: 120/190/260 ms interface tokens, one Motion-based Welcome reveal, and CSS Ken Burns/reveal/stamp/dust/parchment effects. One cancellable deadline controls cinematic advancement; `prefers-reduced-motion` suppresses decorative motion.
- Components: `CompetitionShell`, `DashboardOverview`, `WelcomeTransition`, `RoundCinematic`, `RoundVisualStory`, `RoundOneWorkspace`, `PythonCodeEditor`, `ExecutionConsole`, `SubmissionWorkbench`, brand primitives, shared buttons, and Radix Dialog.

## Verification

- Backend tests: 46 passed and 5 skipped; four skips are Docker probes inaccessible to the test process and one is the Windows symlink-policy probe.
- Embedded PostgreSQL migration/security checks: 13 passed with all five migrations; hosted migration status is 5 applied and 0 pending.
- Frontend unit tests: 22 passed across 7 files, including Welcome, dashboard data, cinematic control, execution source validation, stale polling protection, cancellation, and separate draft/finalization behavior.
- Frontend lint: passed.
- Frontend typecheck: passed.
- Frontend production build: passed.
- Local unauthenticated HTTP checks: `/login` returned 200; `/dashboard` and `/rounds/round-1/cinematic` returned 307 to `/login`; FastAPI health returned 200.
- Phase 4B browser verification: Playwright coverage exists, but the real run is pending a restart of the API/worker and successful Docker probe; no end-to-end success claim is made.
