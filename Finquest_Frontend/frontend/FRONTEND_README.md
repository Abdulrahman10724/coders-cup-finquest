# Finquest Frontend — The Hollow Ledger
### Gringotts Wizarding Bank · Vault Zero Audit Protocol · Round 1

> A **Harry Potter-themed FinTech & Data Science competition console** built for the Coders Cup. Players act as goblin auditors investigating fraudulent ledger entries inside Gringotts Bank before the Ninth Bell strikes at midnight.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | **Next.js 16** (App Router, `use client` pages) |
| UI Library | **React 19** |
| Language | **TypeScript 5** |
| Styling | **Tailwind CSS v4** + custom CSS design tokens |
| Build Tool | **Turbopack** (via `next dev`) |
| State | **localStorage** (prototype-only — final game uses backend) |
| Linting | **ESLint 9** (`eslint-config-next`) |

---

## Getting Started

```bash
# Install dependencies
npm install

# Run dev server (Turbopack)
npm run dev

# Production build
npm run build

# Start production server
npm start

# Lint
npm run lint
```

The app runs at **`http://localhost:3000`** by default.

> **Note:** The app requires a minimum screen width of **768px (laptop/desktop)**. A `LaptopNotice` overlay is shown on smaller viewports.

---

## Player Journey

The app orchestrates a **linear 8-step journey** persisted to `localStorage`:

```
JOIN -> OPENING VIDEO -> GRINGOTTS ARRIVAL -> DASHBOARD
     -> CUSTOMER COMPLAINTS -> DATASET ARCHIVES
     -> INVESTIGATION WORKSPACE -> ROUND 1 RESULTS
```

| Step Key | Screen | Description |
|---|---|---|
| `join` | **Join Screen** | Enter team code to authenticate (mock login) |
| `opening` | **Opening Video Scene** | Cinematic intro / story setup |
| `arrival` | **Arrival Scene** | Griphook welcome dialogue and briefing |
| `dashboard` | **Mission Control Dashboard** | Ledger health metrics, quick nav, guided tour |
| `complaints` | **Customer Complaints** | Read complaint letters from Harry, Ron & Hagrid |
| `archives` | **Dataset Archives** | Filter/search 200+ synthetic transaction records |
| `workspace` | **Investigation Workspace** | Code scratchpad, submission form, hint system |
| `results` | **Round 1 Results** | Score breakdown, clue reveals, character messages |

Players can also jump between steps directly via the **Journey Stepper** navigation bar.

---

## Project Structure

```
src/
+-- app/
|   +-- layout.tsx          # Root layout, global metadata, CSS import
|   +-- page.tsx            # Main orchestrator - all journey steps & state
|   +-- globals.css         # Design token CSS variables + Tailwind base
|
+-- components/
|   +-- shell/              # Persistent app chrome
|   |   +-- TopBar.tsx           # Header: branding, team info, Ninth Bell, actions
|   |   +-- JourneyStepper.tsx   # Step progress bar for navigation
|   |   +-- LaptopNotice.tsx     # Overlay for sub-768px screens
|   |
|   +-- story/              # Onboarding / narrative screens
|   |   +-- JoinScreen.tsx         # Team code entry form
|   |   +-- OpeningVideoScene.tsx  # Cinematic intro scene
|   |   +-- ArrivalScene.tsx       # Griphook arrival dialogue
|   |
|   +-- dashboard/          # Mission Control
|   |   +-- DashboardView.tsx         # Metrics, KPIs, complaint previews
|   |   +-- DashboardTour.tsx         # Griphook guided tooltip tour (6 steps)
|   |   +-- CustomerComplaintsView.tsx # Parchment letter reader (3 complaints)
|   |
|   +-- data/               # Dataset exploration
|   |   +-- DatasetExplorer.tsx   # Filterable/sortable table of 200+ transactions
|   |   +-- RecordDetailDrawer.tsx # Side drawer for single record details
|   |
|   +-- workspace/          # Investigation tools
|   |   +-- InvestigationWorkspace.tsx  # 2-col: code editor + submission form
|   |   +-- SdkStarterKitPanel.tsx      # SDK starter kit file browser
|   |
|   +-- result/
|   |   +-- RoundResultsView.tsx  # Score breakdown + sequential clue reveals
|   |
|   +-- ui/                 # Primitive / reusable UI components
|       +-- Badge.tsx        # Status chips (gold, success, warning, neutral)
|       +-- Button.tsx       # Variants: primary, secondary, ghost, danger, gold-outline
|       +-- Emblem.tsx       # SVG icon set (gringotts, griphook, morsmordre, snape...)
|       +-- Modal.tsx        # Accessible dialog overlay
|       +-- Parchment.tsx    # Aged parchment letter-style card with wax seal
|
+-- lib/
    +-- mock/
        +-- gameState.ts    # Types, localStorage state engine, mock scoring
        +-- datasets.ts     # 200+ synthetic Gringotts transaction records
        +-- dialogue.ts     # All character dialogue, tour steps, story text
```

---

## Component Details

### Shell

#### TopBar
The persistent header shown on all screens after the story scenes. Contains:
- **Gringotts branding** + Round 1 badge
- **Team code & name** display
- **Ninth Bell Toll Indicator** — current bell toll and time remaining
- **Rules button** opens the investigation guidelines modal
- **Griphook Tour button** triggers the guided dashboard walkthrough
- **Reset Demo** clears `localStorage` and returns to the Join screen

#### JourneyStepper
A horizontal progress bar showing all 8 journey steps. Completed steps are clickable for direct navigation.

#### LaptopNotice
Full-screen overlay on `< 768px` viewports, asking the user to switch to a laptop/desktop.

---

### Story Screens

#### JoinScreen
- Team code input (`font-mono` styled)
- Validates code length (minimum 4 characters)
- Recognizes 3 pre-configured sample teams:
  - `AUROR-709` — Order of the Phoenix Audit Unit
  - `RAVENCLAW-42` — Arithmancy Investigation Guild
  - `MINISTRY-11` — Department of Magical Economy
- Any unrecognized code joins as `Investigative Taskforce ({CODE})`
- Quick-select demo credential buttons for testing

#### OpeningVideoScene
Cinematic narrative introduction with story setup.

#### ArrivalScene
Griphook welcome dialogue and mission briefing. Leads into Dashboard + auto-starts the guided tour.

---

### Dashboard

#### DashboardView
The central mission control screen. Displays:
- **Ledger Health Metrics** — discrepancies, missing fields, duplicate count
- **Balance Gap** — unexplained 1,280 Galleon reconciliation gap
- **Customer Complaint Dossier** preview cards (3 complaints)
- **Unknown Counterparties** section (locked — unlocks after submission)
- Navigation CTAs to Complaints, Archives, and Workspace

#### DashboardTour
A 6-step guided tooltip tour narrated by Griphook. Highlights UI sections by targeting specific element `id` attributes:

| Step | Target ID | Topic |
|---|---|---|
| 1 | `tour-health-metrics` | Ledger health stats |
| 2 | `tour-balance-gap` | Gap reconciliation widget |
| 3 | `tour-complaints` | Complaint dossier cards |
| 4 | `tour-ninth-bell` | Deadline indicator in TopBar |
| 5 | `tour-counterparties` | Locked Morsmordre panel |
| 6 | `tour-actions` | Archive & workspace CTAs |

> **Important:** The `id` attributes in `DashboardView` and `TopBar` must match the `targetId` values in `dialogue.ts > DASHBOARD_TOUR_STEPS` exactly.

#### CustomerComplaintsView
Renders full parchment letters for three customer disputes:

| Customer | Vault | Issue | Key TXN |
|---|---|---|---|
| Harry Potter | 687 | 820 Galleon balance discrepancy | TXN-3012 |
| Ron Weasley | 712 | Duplicate 45G charge | TXN-8822 |
| Rubeus Hagrid | 550 | Null amount on settled transaction | TXN-5049 |

---

### Dataset Explorer

#### DatasetExplorer
- Renders **200+ synthetic transaction records** from `lib/mock/datasets.ts`
- Features: column filtering, sorting, search, pagination
- Displays: TXN ID, vault, amount, status, timestamp, anomaly flags

#### RecordDetailDrawer
Side drawer showing full field details for a selected transaction record.

---

### Investigation Workspace

#### InvestigationWorkspace
Two-column layout:

**Left column:**
- **SDK Starter Kit Panel** — read-only file browser of Python starter files
- **Offline Scratchpad** — editable `<textarea>` styled as a code editor (`offline_scratchpad.py`). Does **not** execute code.

**Right column:**
- **Investigation Assistance Tools:**
  - Hint Button — reveals a clue at a simulated -5 pt cost, with confirmation modal
  - Data Cleaning Check — 600ms simulated scan, returns duplicate/null findings
- **Ground Truth Finding Submission Form:**
  - Suspicious Record IDs (comma-separated text input)
  - Primary Issue Category (select dropdown)
  - Supporting Evidence / Transaction Hashes (text input)
  - Confidence Rating (radio: High / Medium / Speculative)
  - Auditor Justification (textarea)
  - Submit -> confirmation modal -> scoring -> results screen

**Issue Category Options:**
- `MULTIPLE` — Multiple Coordinated Anomalies (default)
- `DUPLICATE_RECORDS` — Duplicate Transaction Records
- `MISSING_AMOUNT` — Missing Amount Settlement
- `UNLINKED_BALANCE_GAP` — Unlinked Vault Balance Deficit
- `SHADOW_TRANSFER` — Clandestine Shadow Transfers

#### SdkStarterKitPanel
Displays the SDK starter kit file tree (read-only, placeholder for competition participants).

---

### Results

#### RoundResultsView
Sequential reveal experience — player must click to advance each section:

1. **Score Breakdown** — animated progress bars (Evidence Quality, Data Accuracy, Verified Findings, Penalties) + **Net Score / 150**
2. **Confirmed vs. Missed Findings** table
3. **Dumbledore's Message** — parchment reveal with gold wax seal
4. **Morsmordre Holdings Dossier** — unlocked clue card (`CLUE-R1-094`)
5. **Snape's Sealed Note** — sealed with black wax, click to break seal and read
6. **Future Rounds Preview** — Rounds 2 & 3 teasers (locked)

---

## State Management

All state is held in a single `PrototypeState` object managed in `src/lib/mock/gameState.ts`, persisted to `localStorage` under the key `hollow_ledger_proto_state_v1`.

```typescript
interface PrototypeState {
  teamCode: string;
  teamName: string;
  currentStep: GameJourneyStep;    // 'join' | 'opening' | 'arrival' | 'dashboard'
                                   // | 'complaints' | 'archives' | 'workspace' | 'results'
  hasSeenOpening: boolean;
  hasSeenArrival: boolean;
  hasCompletedTour: boolean;
  isTourActive: boolean;
  currentTourIndex: number;        // 0 - 5
  hintsUsedCount: number;
  cleaningChecksCount: number;
  selectedComplaintId: string | null;
  submission: FindingSubmission | null;
  isSubmitted: boolean;
  simulationResult: SimulationResult | null;
}
```

> **Prototype only.** The final competition evaluates all scoring and session state authoritatively via the Python/FastAPI backend. `evaluateMockSubmission()` in `gameState.ts` is a local simulation only.

---

## Mock Data Layer (`src/lib/mock/`)

| File | Contents |
|---|---|
| `gameState.ts` | `PrototypeState` types, `loadSavedState()`, `saveState()`, `resetPrototypeState()`, `evaluateMockSubmission()` |
| `datasets.ts` | 200+ synthetic Gringotts ledger/transaction records for the Dataset Explorer |
| `dialogue.ts` | All story dialogue: `GRIPHOOK_ARRIVAL`, `DASHBOARD_TOUR_STEPS`, `CUSTOMER_COMPLAINTS`, `DUMBLEDORE_RESULT_MESSAGE`, `MORSMORDRE_CLUE`, `SNAPE_SEALED_NOTE`, `FUTURE_ROUNDS`, `HERMIONE_INVESTIGATION_GUIDE` |

To update **character lines or story text**, edit `dialogue.ts` only — no UI component changes needed.

---

## Design System

The app uses a bespoke **dark forest / Gringotts gold** theme defined via CSS custom properties in `globals.css`.

### Color Tokens

| Token | Value | Usage |
|---|---|---|
| `--hl-bg` | `#0D110E` | Base page background |
| `--hl-void` | `#090C0A` | Deepest background (code editors) |
| `--hl-surface-1` | `#141A15` | Cards / panel layer 1 |
| `--hl-surface-2` | `#1B231D` | Cards / panel layer 2 |
| `--hl-surface-3` | `#242E26` | Cards / panel layer 3 |
| `--hl-gold` | `#D8B974` | Primary brand accent (Gringotts gold) |
| `--hl-gold-deep` | `#C8A45D` | Borders, deep gold |
| `--hl-gold-pale` | `#F2D28A` | Highlighted text on dark backgrounds |
| `--hl-text-primary` | `#F1EBDD` | Main readable text |
| `--hl-text-muted` | `#98A092` | Subdued / secondary labels |
| `--hl-paper` | `#EDE2CB` | Parchment card backgrounds |
| `--hl-success` | `#A3D2AE` | Confirmed findings |
| `--hl-warning` | `#F1C27B` | Missed findings, caution states |
| `--hl-danger` | `#F0A096` | Errors, reset actions |
| `--hl-info` | `#B0D2E1` | Diagnostic / informational outputs |

### Typography

| Role | Font |
|---|---|
| Serif | `Georgia, Times New Roman` — headings, parchment, brand titles |
| Sans | `system-ui / Segoe UI` — body content |
| Mono | `IBM Plex Mono / Menlo` — TXN IDs, code, form fields, badges |

### Utility Classes

| Class | Purpose |
|---|---|
| `.parchment-sheet` | Aged paper radial gradient with shadow and inset glow |
| `.focus-hl` | Gold `outline` on `:focus-visible` for all interactive elements |
| `.tabular-nums` | `font-variant-numeric: tabular-nums` for financial figures |

---

## UI Primitive Components

### Button
| Prop | Values |
|---|---|
| `variant` | `primary` · `secondary` · `ghost` · `danger` · `gold-outline` |
| `size` | `sm` · `md` · `lg` |
| Other | `isLoading`, `disabled`, `icon`, `type`, `onClick`, `className` |

### Badge
| Prop | Values |
|---|---|
| `variant` | `gold` · `success` · `warning` · `neutral` |
| `size` | `sm` · `md` |

### Emblem (SVG Icon Set)
| `type` key | Description |
|---|---|
| `gringotts` | Bank vault icon |
| `griphook` | Goblin auditor |
| `morsmordre` | Dark mark / shell entity |
| `snape` | Potions cauldron |
| `ninth-bell` | Bell toll deadline indicator |

### Modal
Props: `isOpen`, `onClose`, `title`, `maxWidth` (`sm` / `md` / `lg`)

### Parchment
Props: `title`, `subtitle`, `date`, `sealColor` (`gold` / `black`)

---

## Scoring Logic (Mock Simulation)

```
Target IDs: TXN-8822, TXN-5049, TXN-3012, TXN-9944

Base Points : confirmed_count x 25 pts
Quality     : 10 - 25 pts  (based on justification.length > 30)
Evidence    : 20 pts if supportingEvidenceRef provided, else 5 pts
Penalties   : -10 pts if submitted ID count > target count
Net Score   : max(10, base + quality + evidence - penalties)
Max Score   : 150 pts
```

---

## Key Design Decisions

1. **Single-page orchestrator pattern** — `page.tsx` owns all state and renders one view at a time. No router segments; navigation is pure state transitions via `updateState({ currentStep })`.
2. **localStorage for refresh safety** — prototype state survives browser refresh without a backend session.
3. **Dialogue as data** — all story text lives in `lib/mock/dialogue.ts`, separated from UI for easy content editing without touching components.
4. **No code execution** — the offline scratchpad is intentionally display-only. Real code execution is deferred to the competition backend.
5. **Sequential reveal UX** — the results screen uses a click-to-advance pattern for dramatic storytelling effect.
6. **Tour IDs are a contract** — `id` attributes used by `DashboardTour` (e.g. `tour-ninth-bell`) must match `targetId` values in `dialogue.ts > DASHBOARD_TOUR_STEPS` exactly.
7. **Client-only rendering guard** — `page.tsx` renders a loading spinner until `localStorage` hydration completes to avoid SSR/CSR mismatch.

---

## Environment Notes

- `next.config.ts` enables `experimental.agentFeedback`, `cacheComponents`, `partialPrefetching`, and Turbopack CSS loading via `@tailwindcss/turbopack`.
- **No environment variables required** to run the prototype.
- **No API calls** — all data is mock/local. Backend integration is out of scope for this frontend.
