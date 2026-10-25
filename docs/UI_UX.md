# FinQuest UI/UX — Implemented Design System

**Updated:** 2026-10-25
**Scope:** `Finquest_Frontend/frontend/src` (the unrelated visualization directory is excluded)

This document records the design currently implemented in FinQuest. The application uses one Gringotts investigation system across public, authentication, and participant routes. The public landing and briefing establish the story; `/login` handles Supabase credentials; `/welcome` provides the short post-sign-in transition; `/dashboard` presents authoritative competition state; and each released round owns its protected cinematic and workspace.

## Visual direction

FinQuest combines a dark financial operations console with restrained Gringotts details. Near-black vault surfaces, antique-gold rules, parchment text, serif display type, and monospace evidence create the identity. Dossiers, ledgers, seals, dispatches, and security language carry the theme without obscuring application state.

The login page is part of this direction. It uses the same token system, a Gringotts bank image, institutional wordmark and seal, and a focused credential panel.

## Authoritative color tokens

The palette is defined in `src/styles/tokens.css`. `src/app/globals.css` imports the token sheet and supplies global aliases; components should consume semantic custom properties rather than introduce page-specific hex values.

| Role | Token | HEX |
|---|---|---:|
| Primary background | `--color-bg-primary` | `#090C10` |
| Workspace background | `--color-bg-workspace` | `#0D1117` |
| Navigation background | `--color-bg-navigation` | `#0A0D12` |
| Primary panel | `--color-surface-primary` | `#0E131A` |
| Elevated panel | `--color-surface-elevated` | `#11161D` |
| Interactive surface | `--color-surface-interactive` | `#161C24` |
| Selected surface | `--color-surface-selected` | `#18202B` |
| Hover surface | `--color-surface-hover` | `#1F2733` |
| Antique gold | `--color-gold` | `#C9A24A` |
| Highlight gold | `--color-gold-light` | `#EBCF86` |
| Dim gold | `--color-gold-dim` | `#9C7C34` |
| Primary text | `--color-primary-text` | `#F0EDE6` |
| Parchment text | `--color-parchment` | `#EADFC4` |
| Secondary text | `--color-secondary-text` | `#A99F88` |
| Muted text | `--color-muted-text` | `#7B8794` |
| Danger | `--color-danger` | `#D64545` |
| Warning | `--color-warning` | `#D97706` |
| Success | `--color-success` | `#55C57A` |

Parchment artifacts intentionally use ink `#322A20`, muted ink `#655847`, rule `#B9A681`, wax `#682923`, wax edge `#9A4D38`, and wax mark `#D7B986`. These values are for document surfaces.

## Typography

- **Cinzel** (`--font-display`) is used for brand, page titles, mission headings, and high-emphasis actions.
- **Spectral** (`--font-body`) is the default body and narrative face.
- **Marcellus SC** (`--font-label`) supports short institutional labels.
- **JetBrains Mono** (`--font-mono`) is reserved for timers, IDs, hashes, code, data, and operational metadata.

## Spacing, surfaces, and controls

The spacing scale is 4, 8, 12, 16, 20, 24, 32, 40, and 48 px. Corners use 2, 4, 8, and 14 px radii. Participant pages place content in dark panels with thin translucent gold borders and restrained black elevation. Parchment is limited to document metaphors.

Primary controls use antique gold with dark text. Secondary controls use transparent or interactive dark surfaces with gold borders. State colors are paired with text or an icon. Async controls disable while pending and report nearby success or error messages.

Lucide supplies the shared outline icon language. Decorative icons beside visible text are hidden from assistive technology. Icon-only controls require an accessible name.

## Navigation and routes

Public navigation contains `/`, `/briefing`, and `/login`. Calls to action enter authentication.

After a successful credential sign-in, the participant follows `/welcome` and is automatically sent to `/dashboard`. A valid returning Supabase session goes directly from `/login` to `/dashboard`. The Welcome sequence uses one guarded client timer and a tab-scoped deadline only to avoid replay on refresh; authentication and protected-route access always use Supabase server claims. `/story` is retained only as a protected redirect to `/dashboard`.

`src/components/layout/competition-shell.tsx` is the authenticated workspace shell. Its primary navigation contains exactly the active round workspace, Dataset Explorer, and Submissions. Compact Dashboard and sign-out controls remain in the rail footer. Dataset and submission pages keep this same shell. Cinematic and Welcome routes remove application chrome so their transitions remain focused.

Canonical workspaces `/round-1`, `/round-2`, and `/round-3` remain protected. Round entry uses `/rounds/[id]/cinematic`; that route verifies access through `GET /rounds/{id}` before rendering a story. Former preview and transition URLs still redirect to canonical routes.

## Page conventions

- **Landing and briefing:** wide editorial sections, Gringotts imagery, concise competition information, and one clear login action.
- **Login:** two-column institutional identity and credential panel. A fresh browser profile sees the form; an existing valid Supabase session proceeds to the dashboard.
- **Welcome:** short full-screen vault transition with institutional seal, title reveal, guarded automatic dashboard handoff, Skip control, and reduced-motion behavior.
- **Round cinematic:** protected full-screen eight-scene sequence selected by backend-authorized round ID. It uses animated artwork, timed titles and dialogue, ledger/stamp/parchment effects, a generated Web Audio score, pause/mute/Next/Back/Replay/Skip controls, and automatic workspace entry after Scene 8.
- **Dashboard:** intentionally limited to investigator identity/countdown, one active mission with three vault states and the authoritative Enter Round action, latest Owl Dispatch, current submission state, and one published-event intelligence bulletin.
- **Round 1:** restored IDE-style workspace with official briefing, released dataset link, persisted Python draft, evidence attachments, finalization, and an explicit unavailable runner/results/tests state.
- **Rounds 2 and 3:** backend-controlled access, official challenge links, and a labelled future simulation boundary. No fabricated outcome is shown.
- **Dataset explorer:** private preview and signed-download actions within the authenticated shell.
- **Submission workbench:** visible labels, recoverable drafts, private evidence upload, finalization confirmation, and inline feedback.

## Motion

Round cinematics use CSS keyframes for Ken Burns movement, dust, fades, stamps, warning pulses and parchment reveals. One cancellable deadline owns automatic scene advancement; a separate progress ticker cannot change scenes. Manual navigation invalidates the prior deadline, and unmount cancels both callbacks. The Web Audio score changes intensity by scene. Welcome uses Motion for React for a single title/seal entrance. Shared interface durations are 120 ms for immediate feedback, 190 ms for normal state change, and 260 ms for ordinary reveals.

| Earlier behavior | Current behavior |
|---|---|
| Login automatically launched the full Round 1 story | Login launches a short Welcome sequence, then the dashboard |
| Interval state updater could advance a scene twice | One cancellable deadline advances exactly one scene |
| Preview pages implied live competition state | Preview URLs redirect to canonical, backend-backed routes |
| Round controls simulated success and output | Missing execution/simulation is an explicit disabled boundary |
| Multiple palettes produced inconsistent transitions | Shared tokens and motion durations provide one rhythm |

Timed story content includes pause, mute, skip and direct scene-navigation controls. The CSS animation layer is disabled by `prefers-reduced-motion`; the timed scene controller remains available through its manual controls.

## Desktop and responsive requirements

The competition workspace is desktop-first and intended for 1366, 1440, and 1920 px widths. Content must remain readable beside the persistent navigation rail, with stable maximum widths and no page-level horizontal scrolling. Existing breakpoints reorganize dense grids and reduce the rail at narrower widths. Mobile competition workspaces remain a later requirement; public and login pages provide more flexible small-screen layouts.

## Reusable patterns

- `CompetitionShell`: exact round/dataset/submission navigation plus Dashboard and sign-out utilities.
- `DashboardOverview`: authoritative identity, round, dispatch, submission, and bulletin composition.
- `WelcomeTransition`: one guarded post-sign-in sequence and automatic dashboard handoff.
- `PageHeading`, `StatusMark`, and `InlineError`: participant page states.
- `SubmissionWorkbench`: schema-driven draft, evidence, and finalization flow.
- `RoundOneWorkspace`: IDE-style code draft, investigation notes, evidence, and official finalization using the same submission APIs.
- `RoundVisualStory` and `RoundCinematic`: deterministic eight-scene playback, generated score, backend access gate, and round-specific workspace handoff.
- `Brand`, `BankSeal`, `Wordmark`, `RuneLogo`, and `VaultBackdrop`: identity.
- Shared buttons and Radix Dialog: keyboard-accessible controls and overlays.

## Known limits

- Round 2/3 simulations, execution output, evaluation, judge review, and leaderboard data do not yet have working backend services.
- The deployed introduction-completion marker and endpoint remain compatible backend fields, but the new Welcome and round-cinematic flow does not require or mutate that marker.
- Some cinematic artwork retains local effect colors. Product surfaces and controls use centralized semantic tokens.
- Browser visual QA at the requested desktop widths could not run because the in-app browser kernel failed to initialize. Build, lint, type, unit, and embedded database checks cover code integrity but do not replace screenshot review.

Page-by-page status is recorded in `UI_IMPLEMENTATION_STATUS.md`.
