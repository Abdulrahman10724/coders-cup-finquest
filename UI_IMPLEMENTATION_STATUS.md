# FinQuest UI Implementation Status

**Updated:** 2026-10-25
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
| Login | `/login` | `src/app/login/page.tsx`, `src/features/auth/login-form.tsx` | Unified credential design | Real Supabase password auth; successful and already-authenticated visits enter `/story`, which resolves the durable marker | No recovery route |
| First-entry story | `/story` | `src/app/(participant)/story/page.tsx`, `src/components/cinema/RoundVisualStory.tsx`, `src/lib/score.ts` | Full-screen Round 1 cinematic restored from `bb316c8` | Protected; eight timed scenes use animated artwork, dialogue cues, generated Web Audio score and playback controls; skip/finish POSTs `/me/intro-complete`; returning participants redirect; `/story?replay=1` supports explicit replay | Intro migration is deployed; completion POST and browser audio policy still need a manual browser journey check |
| Dashboard | `/dashboard` | `src/app/(participant)/dashboard/page.tsx` | Unified authenticated design | `/me`, `/rounds`, `/story-events` | No aggregate finance/simulation API |
| Round register | `/rounds` | `src/app/(participant)/rounds/page.tsx` | Unified authenticated design | Real list, timing, status, and submission counts from `/rounds` | Completion remains challenge-submission based |
| Round detail | `/rounds/[id]` | `src/app/(participant)/rounds/[id]/page.tsx` | Unified authenticated design | Real release gate and challenges from `/rounds/{id}` | Generic view |
| Round 1 command | `/round-1` | route page + `features/rounds/round-one-workspace.tsx` | Restored IDE-style round design | Official round/challenge/dataset data, persisted code and notes, evidence upload, draft save, and finalization | Runner/results/tests honestly remain unavailable |
| Round 2 boundary | `/round-2` | `src/app/(participant)/round-2/page.tsx`, `features/rounds/round-boundary.tsx` | Unified round design | Uses official state/detail and challenge links | Simulation and decisions are explicit future boundaries |
| Round 3 boundary | `/round-3` | Same boundary component | Unified round design | Uses official state/detail and challenge links | Crisis simulation is not implemented |
| Challenge register | `/challenges` | `src/app/(participant)/challenges/page.tsx` | Unified authenticated design | Real `/challenges` list and states | No organizer filters |
| Challenge and response | `/challenges/[id]` | challenge page + `SubmissionWorkbench` | Unified authenticated design | Real challenge, draft, evidence upload, and finalization APIs | No execution/evaluation feedback |
| Dataset explorer | `/datasets` | `src/app/(participant)/datasets/page.tsx` | Unified authenticated design | Real list, private CSV preview, and signed download | Search applies to the loaded preview page |
| Submission ledger | `/submissions` | `src/app/(participant)/submissions/page.tsx` | Unified authenticated design | Real team drafts and finalized versions | No evidence retrieval/review detail |
| Story messages | `/messages` | `src/app/(participant)/messages/page.tsx` | Unified authenticated design | Real released events and read receipts | Uses polling rather than realtime |
| Team information | `/team` | `src/app/(participant)/team/page.tsx` | Unified authenticated design | Real profile/team/member data | Read-only |
| Participant shell | protected routes | `layout.tsx`, `CompetitionProvider`, `CompetitionShell` | Single authenticated shell | Server auth gate, initial API load, polling, sign-out | Desktop-first |
| Dashboard preview alias | `/dashboard-preview` | redirect page | Redirect | Redirects to `/dashboard` | No duplicate mock screen |
| Submission preview alias | `/submissions-preview` | redirect page | Redirect | Redirects to `/submissions` | No duplicate mock screen |
| Leaderboard alias | `/leaderboard` | redirect page | Redirect | Redirects to dashboard | Real leaderboard backend/UI is missing |
| Transition alias | `/transition/round-2` | redirect page | Redirect | Redirects to `/round-2` | Transition is represented by backend round state |
| Not found / global error | framework fallback | `not-found.tsx`, `error.tsx` | Unified token system | Return/retry behavior | Could receive more route-specific recovery copy |

## A. Pages using the new design

All active public and participant routes now use the centralized palette and current Gringotts language:

- `/`, `/briefing`, and `/login`
- `/story` and `/dashboard`
- `/rounds`, `/rounds/[id]`, `/round-1`, `/round-2`, and `/round-3`
- `/challenges`, `/challenges/[id]`, `/datasets`, `/submissions`, `/messages`, and `/team`
- Global error and not-found surfaces consume the same tokens

The redesign keeps useful dossier, ledger, parchment, and seal components while normalizing their colors, typography, shell, and routing.

## B. Pages still using the old design

None of the active application routes retain the former palette or competing sidebar. The mock Round 1 implementation was replaced by a backend-connected workspace that preserves its IDE visual direction.

## C. Partially redesigned pages

No active route intentionally mixes two design systems. Round 2 and Round 3 are complete visual boundary screens but remain **functionally partial** because their planned decision/simulation services do not exist. Round 1 is connected for challenge/submission work but its runner is an explicit disabled state.

## D. Missing UI screens

- Organizer/admin management for users, teams, rounds, challenges, datasets, story events, clues, and releases.
- Judge queue, evaluation detail, feedback, and score release.
- Execution progress, logs, artifacts, timeout, retry, and cancellation.
- Persisted Round 2/3 decision entry, simulation outcome, and replay/history.
- API-backed leaderboard and released score detail.
- Clue inventory and release surfaces.
- Submission evidence retrieval and evaluator feedback detail.
- Password recovery.
- Fully adapted mobile competition workspace.

## E. UI/UX improvements remaining

1. Run the full login → story completion → dashboard → returning-login browser journey against hosted Supabase.
2. Build execution/evaluation services before enabling runner output.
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
- Motion: 120/190/260 ms tokens, transform/opacity transitions, plus CSS Ken Burns, reveal, stamp, dust and parchment animation for the eight-scene story; `prefers-reduced-motion` suppresses those CSS animations.
- Components: `CompetitionShell`, `PageHeading`, `StatusMark`, `InlineError`, `SubmissionWorkbench`, `RoundOneWorkspace`, `RoundVisualStory`, brand primitives, shared buttons, and Radix Dialog.

## Verification

- Backend tests: 25 passed.
- Embedded PostgreSQL migration/security checks: 10 passed with all four migrations.
- Frontend unit tests: 9 passed.
- Frontend typecheck: passed.
- Frontend production build: passed.
- Visual browser review: unavailable because the in-app browser kernel failed to initialize; no screenshot claim is made.
