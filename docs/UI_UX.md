# FinQuest UI/UX — Implemented Design System

**Updated:** 2026-10-25
**Scope:** `Finquest_Frontend/frontend/src` (the unrelated visualization directory is excluded)

This document records the design currently implemented in FinQuest. The application now uses one Gringotts investigation system across public, authentication, and participant routes. The public landing and briefing establish the story; `/login` handles Supabase credentials; `/story` is a protected, first-entry cinematic; and `CompetitionShell` provides the authenticated workspace.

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

After authentication, the participant follows `/story` on first entry. Story completion is stored on the profile. Returning participants proceed to `/dashboard`.

`src/components/layout/competition-shell.tsx` is the single authenticated navigation shell:

- Dashboard (`/dashboard`)
- Mission chronology (`/rounds`)
- Challenges (`/challenges`)
- Dataset explorer (`/datasets`)
- Submissions (`/submissions`)
- Story messages (`/messages`)
- Team information (`/team`)

The shell shows participant identity, official countdown, unread messages, active route, and sign-out. Canonical aliases `/round-1`, `/round-2`, and `/round-3` are protected within this shell. Former preview and transition URLs redirect to canonical routes.

## Page conventions

- **Landing and briefing:** wide editorial sections, Gringotts imagery, concise competition information, and one clear login action.
- **Login:** two-column institutional identity and credential panel; authenticated visitors enter `/story`, which resolves first-time or returning state.
- **Opening story:** protected full-screen eight-scene Round 1 cinematic. It uses animated bank, ledger, vault and records artwork; timed titles and dialogue; ledger/stamp/parchment effects; a generated Web Audio score; and pause, mute, scene navigation and skip controls. Skip and completion persist the introduction marker before navigation; dashboard and Round 1 expose an explicit replay action for returning participants.
- **Dashboard and registers:** dossier summaries, status marks, backend loading/error/empty states, and links to official records.
- **Round 1:** restored IDE-style workspace with official briefing, released dataset link, persisted Python draft, evidence attachments, finalization, and an explicit unavailable runner/results/tests state.
- **Rounds 2 and 3:** backend-controlled access, official challenge links, and a labelled future simulation boundary. No fabricated outcome is shown.
- **Dataset explorer:** private preview and signed-download actions within the authenticated shell.
- **Submission workbench:** visible labels, recoverable drafts, private evidence upload, finalization confirmation, and inline feedback.

## Motion

The active opening cinematic uses CSS keyframes for Ken Burns movement, dust, fades, stamps, warning pulses and parchment reveals. Its scene timer drives dialogue, effects and progress, while the Web Audio score changes intensity by scene. Other UI motion uses `motion/react` and CSS transitions. Shared interface durations are 120 ms for immediate feedback, 190 ms for normal state change, and 260 ms for reveals.

| Earlier behavior | Current behavior |
|---|---|
| Public story could lead into a mock round | Protected story persists completion and enters the real dashboard |
| Preview pages implied live competition state | Preview URLs redirect to canonical, backend-backed routes |
| Round controls simulated success and output | Missing execution/simulation is an explicit disabled boundary |
| Multiple palettes produced inconsistent transitions | Shared tokens and motion durations provide one rhythm |

Timed story content includes pause, mute, skip and direct scene-navigation controls. The CSS animation layer is disabled by `prefers-reduced-motion`; the timed scene controller remains available through its manual controls.

## Desktop and responsive requirements

The competition workspace is desktop-first and intended for 1366, 1440, and 1920 px widths. Content must remain readable beside the persistent navigation rail, with stable maximum widths and no page-level horizontal scrolling. Existing breakpoints reorganize dense grids and reduce the rail at narrower widths. Mobile competition workspaces remain a later requirement; public and login pages provide more flexible small-screen layouts.

## Reusable patterns

- `CompetitionShell`: navigation, countdown, identity, unread state, and sign-out.
- `PageHeading`, `StatusMark`, and `InlineError`: participant page states.
- `SubmissionWorkbench`: schema-driven draft, evidence, and finalization flow.
- `RoundOneWorkspace`: IDE-style code draft, investigation notes, evidence, and official finalization using the same submission APIs.
- `RoundVisualStory`: protected eight-scene Round 1 cinematic, playback controls, generated score, visual effects, and completion handoff.
- `Brand`, `BankSeal`, `Wordmark`, `RuneLogo`, and `VaultBackdrop`: identity.
- Shared buttons and Radix Dialog: keyboard-accessible controls and overlays.

## Known limits

- Round 2/3 simulations, execution output, evaluation, judge review, and leaderboard data do not yet have working backend services.
- The fourth migration, which persists introduction completion, is applied on the configured Supabase project.
- Some cinematic artwork retains local effect colors. Product surfaces and controls use centralized semantic tokens.
- Browser visual QA at the requested desktop widths could not run because the in-app browser kernel failed to initialize. Build, lint, type, unit, and embedded database checks cover code integrity but do not replace screenshot review.

Page-by-page status is recorded in `UI_IMPLEMENTATION_STATUS.md`.
