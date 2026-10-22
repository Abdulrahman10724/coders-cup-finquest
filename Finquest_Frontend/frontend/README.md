# FinQuest — Phases 1–2

A desktop-first Gringotts competition entrance and six-scene opening story.
This session intentionally does not implement sign-in, the participant dashboard,
Python execution, official submissions, financial simulation or admin controls.
The older `FRONTEND_README.md` documents an absent prototype, not this application.

## Run locally

Node 22.22+ is recommended. From this directory:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open **http://localhost:3000**. The landing page is `/`; the opening is `/story`.
Use `npm.cmd` in Windows PowerShell if the execution policy blocks `npm.ps1`.
On other shells, `npm` works. Neither Supabase nor FastAPI is needed for these
public introduction screens. No fake authentication occurs.

```powershell
npm.cmd run build
npm.cmd start
```

## Verify

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run test:db
```

Interaction tests cover chapter navigation, skip, replay, keyboard boundaries,
dialog focus restoration, opt-in autoplay and reduced-motion manual playback.
Motion rendering is mocked in these tests; actual animation and laptop visual
QA still require a real browser. Test 1366×768, 1440×900 and 1920×1080, including
keyboard-only navigation, zoom and the reduced-motion setting.

The database suite uses embedded PostgreSQL (PGlite) and minimal auth/storage
schema stubs. It executes both SQL migrations and checks team isolation,
unreleased resources, staff reads, write denial, immutable datasets, constraints,
and seed repeatability. It does not verify remote Supabase Auth or Storage APIs.

## Design system

Tokens live in `src/app/globals.css`. Cinzel and Inter are served locally from
Fontsource packages. Radix-based shadcn-style Button/Dialog primitives provide
semantics, focus management and reusable variants. `components.json` configures
future shadcn additions. Lucide supplies icons; Motion is isolated to the story.
The landing is server-rendered; both routes are statically prerendered.

The scene player defaults to manual pacing. Optional playback advances every ten
seconds, pauses when the tab is hidden, and stops at the final invitation. Skip
and Begin investigation open the same honest preview handoff. Neither grants
round access nor saves official progress. Intro state is in memory and resets
on reload. There is no video or audio requirement, and text remains usable if
the artwork fails. No leaderboard, practice round or mobile-specific UI exists.

## Assets and configuration

The local vault asset is `public/assets/gringotts-vault.webp` (1536×1024, 270,732
bytes). It was generated with the built-in image tool; its prompt and provenance
are recorded in `docs/ASSETS.md` at the repository root. No film stills, character
likenesses or soundtrack files are used. Font license texts ship in the respective
Fontsource packages. The bank mark and story documents are original SVG/CSS.

`.env.example` lists future public frontend configuration. Never place a service
role key in a `NEXT_PUBLIC_` variable. `src/types/api.ts` mirrors the implemented
FastAPI health/error contracts; later competition contracts belong alongside
their tested endpoints.

See root `docs/ARCHITECTURE.md`, `docs/PROGRESS.md`, and `Finquest_backend/supabase/README.md` for
the architecture, verification record and database application steps.
