# FinQuest Round 2 Frontend — Complete Integration and Backend Handover Report

## Executive status

The standalone `round2_frontend/` prototype has been adapted into the existing FinQuest Next.js application and is now the component rendered by the protected participant route `/round-2`. The source prototype remains intact. This work is frontend-only: no FastAPI, Supabase, database, authentication, Round 1, Round 3, or admin source was changed.

The integrated experience is a local prototype. It deliberately does **not** call Round 2 backend APIs. Its borrower records, evidence, rules, timer, decisions, treasury state, and receipt are browser-local mock data. The former API-connected Round 2 workspace remains in the repository but is no longer the page rendered at `/round-2`.

### Verification classification

- Route wiring and production compilation: **WORKING FRONTEND**
- Integrated component tests: **WORKING FRONTEND**
- Visual interaction walkthrough in the Next.js runtime: **WORKING FRONTEND**
- Team-specific persistence, authorization, authoritative calculations, and submission: **BACKEND REQUIRED**
- Authenticated browser traversal of the protected `/round-2` route: **NOT VERIFIED** because no participant credentials/session were used during this frontend-only task. The route itself compiled successfully and directly imports the tested component.
- Capacity for 60–70 teams: **NOT VERIFIED**; no load test was run.

## 1. Scope and implementation summary

### Verified paths and frameworks

| Item | Verified value |
|---|---|
| Repository | `C:/Users/User/Desktop/coders-cup-finquest` |
| Source prototype | `round2_frontend/` |
| Existing frontend | `Finquest_Frontend/frontend/` |
| Source framework | Vite 8.3, React 19, TypeScript, Tailwind CSS 4 |
| Destination framework | Next.js 16.4.2 App Router, React 19.3, TypeScript, Tailwind CSS 4 |
| Protected participant route | `/round-2` |
| Route entry | `Finquest_Frontend/frontend/src/app/(participant)/round-2/page.tsx` |
| Integrated client entry | `Finquest_Frontend/frontend/src/features/round-two/replacement/round-two-replacement.tsx` |
| Persistence key | `gringotts_credit_council_r2_restructured_v1` in `localStorage` |

The source is a state-driven single-page React prototype. `round2_frontend/src/main.tsx` mounts `App.tsx` with `createRoot`; it has no React Router. The integrated version converts that entry into a Next.js client component and preserves its internal screen state machine.

### Dependencies and architectural decisions

- The integrated code uses the destination application's existing React, Tailwind, and `lucide-react` dependencies. No dependency was installed and no package manifest was changed.
- Source-declared `motion` and `@google/genai` packages are not imported by the implemented prototype, so they were not added to the destination.
- Browser-only state is behind a client boundary and a hydration-safe `useSyncExternalStore` check. Persisted state is loaded only in the browser.
- Prototype CSS is scoped to `.round-two-replacement` (including an `@scope` block) so its typography, headings, scrollbars, colors, and animations do not leak into other FinQuest routes.
- The destination participant layout remains in place. `/round-2` is already classified as an immersive/unframed workspace by `src/components/layout/competition-shell.tsx`; the existing participant sidebar and auth/competition providers remain authoritative.
- The original API-connected implementation is retained unchanged in `src/features/round-two/treasury-workspace.tsx`, `use-treasury-workspace.ts`, `treasury-tools.tsx`, and related files. This preserves its implementation for the later backend integration phase but it is not mounted by the new page.

### Integrated file tree

```text
Finquest_Frontend/frontend/
├─ src/app/(participant)/round-2/page.tsx
├─ src/features/round-two/replacement/
│  ├─ round-two-replacement.tsx       # client entry, navigation, state updates, persistence
│  ├─ round-two-replacement.css       # scoped theme, responsive layout, animations
│  ├─ components/
│  │  ├─ BriefingScreen.tsx           # mission opening screen
│  │  ├─ CouncilTableScreen.tsx       # six borrower folders, desk/list views
│  │  ├─ DossierScreen.tsx            # seven-document review and comparison
│  │  ├─ MaraudersMapScreen.tsx       # relationship graph and evidence inspector
│  │  ├─ DecisionSlipScreen.tsx       # manual matrix, policy, terms, evidence, save
│  │  ├─ TreasuryScreen.tsx           # portfolio totals, validation, local seal/receipt
│  │  └─ TopBar.tsx                   # navigation, timer, policy/evidence/settings overlays
│  ├─ data/scenarioData.ts            # all mock borrower, document, graph, policy and hidden data
│  ├─ types/gameState.ts               # complete local state model and initial state
│  └─ lib/
│     ├─ mapGeometry.ts                # graph rail/label geometry helpers
│     └─ soundEffects.ts               # synthesized Web Audio cues
├─ tests/round-two-replacement.test.tsx
└─ artifacts/round-two-replacement/   # browser screenshots and audit JSON
```

### Source-to-destination migration map

| Source | Destination | Adaptation |
|---|---|---|
| `round2_frontend/src/App.tsx` | `.../replacement/round-two-replacement.tsx` | Added client boundary, hydration-safe initialization, scoped style import; preserved screen/state hierarchy. |
| `round2_frontend/src/components/*.tsx` | `.../replacement/components/*.tsx` | Preserved components; corrected lint-safe local UI state and responsive dossier tabs. |
| `round2_frontend/src/data/scenarioData.ts` | `.../replacement/data/scenarioData.ts` | Copied unchanged scenario truth and local fixtures. |
| `round2_frontend/src/types/gameState.ts` | `.../replacement/types/gameState.ts` | Preserved local state contract. |
| `round2_frontend/src/lib/*.ts` | `.../replacement/lib/*.ts` | Preserved geometry and audio behavior; one unused geometry field is explicitly consumed for lint correctness. |
| `round2_frontend/src/index.css` | `.../replacement/round-two-replacement.css` | Removed duplicate Tailwind import and globally invasive selectors; scoped all prototype styles. |
| `round2_frontend/src/main.tsx` | Not copied | Vite bootstrap replaced by the Next.js page importing the client entry. |
| `round2_frontend/package.json`, Vite config | Not copied | Existing Next.js configuration and manifests remain authoritative. |
| Source `public/` item | Not copied | It is a text prompt/reference, not a runtime visual asset. |

### Existing-feature compatibility gap

The former `TreasuryWorkspace` is a real API client for scenario loading, drafts, finalization, treasury tools, evidence, notes, strategies, hearings, audits, clues, and immutable contracts. The new design has conceptual equivalents for borrower review, evidence, analysis, allocation, and finalization, but its data shapes and interactions are local and materially different. Reconnecting them would be backend integration, explicitly excluded from this task. Therefore:

- the old implementation remains available in source;
- no backend service was deleted or modified;
- no existing endpoint was called from the replacement;
- its server-backed draft/finalization behavior is **EXISTING INTEGRATION UNCHANGED, NOT MOUNTED**;
- the new design's equivalent actions are **MOCK/LOCAL ONLY** until a deliberate adapter is implemented.

## 2. Complete screen-by-screen documentation

### 2.1 Mission briefing

**File:** `components/BriefingScreen.tsx`  
**Entry:** first screen in a fresh local state.  
**Purpose:** introduces Chamber II, the six petitions, 400 G reserve, 45-minute council session, and documentary investigation.

The screen contains the mission title, explanatory copy, rules/expectations, decorative Gringotts seal and an action that enters the Council Table. Clicking the action sets `GameState.screen` to `council_table`. It does not contact a server or validate round release. The introductory animation and reduced-motion styling are CSS-driven.

Status: **WORKING FRONTEND / MOCK-LOCAL ONLY**.

### 2.2 Global command bar and overlays

**File:** `components/TopBar.tsx`  
**Visible on:** Council Table, borrower workspace, and Treasury.

Controls and states:

- Council Table breadcrumb/action returns to `council_table`.
- Borrower identity and `Dossier`, `Map`, `Decision Slip` tabs switch `activeBorrowerTab` while staying in `borrower_workspace`.
- Timer derives seconds remaining from the persisted `roundStartTimestamp` and the 2,700-second duration. It updates once per second. At zero it displays a dismissible expiry overlay; it does not lock editing or submit anything.
- `Documents opened: X / 7` uses the active borrower's `openedTabs`.
- Evidence Tray displays the active borrower's pinned documents, supports opening the originating dossier tab, and allows removal through the parent toggle handler.
- Treasury action sets the screen to `treasury`.
- Settings popover toggles synthesized sound and reduced motion and exposes reset.
- Lending Policy drawer displays all three local policy clauses.
- Reset confirmation replaces the entire local state with a fresh state and rewrites the localStorage key.
- Developer Inspection Mode is only reachable through `Ctrl+Shift+D` when `ENABLE_DEVELOPER_INSPECTION_MODE` is changed to `true`; it is `false` in the shipped code.

Status: controls **WORKING FRONTEND**; timer enforcement and authority **BACKEND REQUIRED**.

### 2.3 Council Table

**File:** `components/CouncilTableScreen.tsx`  
**Entry:** briefing action or Back to Council.  
**Destinations:** borrower dossier or Treasury.

The screen renders a 400 G central reserve, six physical borrower folders, review status, requested amount, enterprise, and decorative seals. It supports desk and list views. Selecting a folder marks its dossier opened, selects its Loan Petition, sets the borrower as active, and opens the dossier workspace. The last opened borrower is a presentation convenience stored in `sessionStorage` under `finquest:r2:last-opened-borrower`; authoritative work is still in `GameState`/localStorage. A borrower can be highlighted when returning from Treasury.

Statuses are produced by `getBorrowerReviewStatus`: saved decisions are Approved or Rejected; any touched work makes a record In progress; otherwise it is Not reviewed.

Status: **WORKING FRONTEND / MOCK-LOCAL ONLY**.

### 2.4 Borrower Dossier

**File:** `components/DossierScreen.tsx`  
**Entry:** selecting a borrower folder; defaults to Loan Petition.  
**Destinations:** Map, Decision Slip, cross-linked document tabs.

The left declared-petition card displays requested amount, income, expenses, existing debt, remaining income, score, and collateral. Its visual calculations are presentation-only:

- coin stacks use a locally chosen visual coin scale;
- the balance scale tilt is clamped from the loan/collateral difference;
- the score gauge clamps the displayed score to 500–850.

The card can be collapsed per borrower. The document area implements exactly seven tabs:

1. Loan Petition
2. Supplier Contract
3. Financial Statement
4. Collateral Register
5. Bank Statement
6. Historical Transaction Extract
7. Monthly Records

Each tab renders its local document title, reference, date, issuer, seal, narrative, fields, optional reference links, and signature. Opening a tab adds it to `openedTabs`. Cross-references push the current tab onto a local back-history and open the linked tab. Pin toggles the document in the Evidence Tray. Compare renders a second independently selectable document beside the primary document. Examination Lens reveals `lensFinePrint` where present. Monthly Records renders the six source rows and proportional cash-in/cash-out/debt bars; it does not compute a lending result. All seven tabs are visible at the verified desktop sizes.

Status: **WORKING FRONTEND / MOCK-LOCAL ONLY**.

### 2.5 Relationship Map

**File:** `components/MaraudersMapScreen.tsx`  
**Helpers:** `lib/mapGeometry.ts`.  
**Entry:** Map tab or View Connections.  
**Destinations:** source dossier document, Decision Slip.

The screen renders a railway-styled graph across five fixed columns: Borrower, Enterprise, Supplier & Kin, Payment Account, Historical Record. It has map/list modes, search, category filters, reveal-all, progressive neighbor reveal, edge hover/selection, node inspection, and source-evidence actions. Edge categories are Ownership, Supplier relationships, Transactions, Guarantees, and Historical references. Edge status is Verified, Unverified, or Conflicting.

Selecting a relationship opens an inspector containing verb, payment detail where present, evidence reference, date, status, and excerpt. The user can open its source document, pin the source, or cite it in the Decision Slip. Revealed node IDs persist per borrower. Search/filter/inspector visibility are transient component state and do not persist.

Status: **WORKING FRONTEND / MOCK-LOCAL ONLY**.

### 2.6 Matrix Evaluation and Decision Slip

**File:** `components/DecisionSlipScreen.tsx`  
**Entry:** Decision Slip tab or Open Decision Slip.  
**Destination:** Council Table after a valid local save.

The left page contains eight manually entered Matrix Evaluation fields:

- FCF
- Maximum Payment
- Payment Burden
- PD
- LGD
- LTV
- ECL
- Expected Net Profit

These are string inputs. The frontend does **not** calculate or verify the financial formulas. Each line has a `Recheck later` flag. The progress count only counts non-empty values; completion of these eight manual fields is displayed but is not part of the final save blocker.

The right page contains:

- one of three compliance stamps;
- evidence selection from pinned documents plus an up-to-80-character Why note;
- integer annual rate from 5% to 20%, controlled by dial/buttons/keyboard;
- explicit Confirm Rate lock;
- duration of 3, 6, or 9 months;
- whole-number allocation, constrained locally to 0 through requested amount;
- quick allocations for 0, approximately half, or full request;
- rejection confirmation, which records zero allocation and bypasses rate/duration/allocation requirements;
- team signature, including a convenience signature value `Council Underwriting Team`;
- Seal & Save Slip.

For an approval, the local required checklist is: compliance stamp, selected and confirmed rate, duration, positive whole-number allocation no greater than request, and non-empty signature. For rejection, compliance and signature remain required, while terms/allocation are bypassed. Evidence and all eight manual fields are not required by the current local save validator. A save creates `SavedDecisionSnapshot` and `SavedSlipRecord`, clears unsaved state, and updates the Council/Treasury status.

Coin heap visuals use 1 coin = 2 G, or 4 G when the request exceeds 24 G, capped at 12 coins. `Treasury remaining` deducts only other borrowers' saved approved allocations. It is advisory and does not reserve funds atomically.

There is no separate Interest Rate Burst Clock in the integrated source. The only clock is the 45-minute round timer. The interest control is a 5–20% integer dial, not an expiring burst mechanic.

Status: UI and local validation **WORKING FRONTEND**; financial truth and policy enforcement **BACKEND REQUIRED**.

### 2.7 Treasury allocation and final Credit Council

**File:** `components/TreasuryScreen.tsx`  
**Entry:** Treasury action.  
**Destinations:** edit borrower slip, jump to Council folder, return to Council, local receipt.

The screen sums only saved Approved allocations. It displays the 400 G reserve, allocated amount, non-negative remaining amount, and an Over by amount when applicable. Its table lists every borrower, status, request, allocation, rate, duration, compliance result, and actions. Unsaved borrowers link back for review; saved records link to editing.

The final portfolio can be locally sealed only when:

- all six borrowers are Approved or Rejected;
- saved Approved allocations total at most 400 G;
- no saved allocation exceeds that borrower's request;
- the portfolio has not already been sealed.

The confirmation modal warns that the action is final. A 420 ms seal animation then sets `portfolioSealed`, local timestamp, and a generated `LOCAL-DEMO-R2-HHMMSS` reference. The receipt modal lists local decisions and explicitly says it is a local demo receipt. Sealing makes the local UI read-only. There is no network request, immutable database contract, idempotency key, or server receipt.

Status: **WORKING FRONTEND / MOCK-LOCAL ONLY**.

## 3. Full borrower, evidence, and scenario data inventory

### Type inventory

All types below are defined in `data/scenarioData.ts` unless noted.

| Type | Fields and units |
|---|---|
| `DocumentFieldItem` | `id: string`, `label: string`, `value: string`, optional `refCode`, optional `linkedTab`, optional `lensFinePrint` |
| `MonthlyRecordRow` | `month: string`, `cashIn: number`, `cashOut: number`, `debtPayments: number`, `closingBalance: number`; monetary figures are Galleons |
| `BorrowerDocument` | `id`, `tab`, `title`, `referenceNumber`, `date`, `issuer`, `sealText`, `introText`, `fields`, optional `monthlyRows`, `signature` |
| `MapNode` | `id`, `name`, `shortId`, `aliases[]`, `column: 0..4`, `row: 0..2`, optional `initialRevealed` |
| `MapEdge` | `id`, `fromNodeId`, `toNodeId`, `verb`, optional `paymentDetail`, `category`, `hoverSentence`, `sourceDocId`, `sourceTab`, `referenceNumber`, `date`, `verificationStatus`, `thumbnailExcerpt` |
| `BorrowerScenario` | identity/reference fields, purpose, seal styling, `declaredPetition`, seven `documents`, `mapNodes`, `mapEdges` |
| `PolicyClause` | `id`, `clauseNumber`, `title`, `body` |
| `OrganizerScenarioTruth` | `borrowerId`, `category`, `prohibitedRouteExists`, `summary`; server-sensitive in production |

`types/gameState.ts` defines:

- `ManualCalculations`: eight string fields named above.
- `RecheckFlags`: boolean record over the eight calculation keys.
- `CitedDocumentEntry`: `cited: boolean`, `why: string`.
- `AttachedEvidenceRecord`: `docId`, `title`, `referenceNumber`, `why`.
- `SavedSlipRecord`: borrower name, eight fields, recheck flags, compliance stamp, attached evidence, rate, rate confirmation, duration, allocation, rejection, signature, and saved time.
- `SavedDecisionSnapshot`: Approved/Rejected status, allocation, rate, duration, compliance and saved time.
- `BorrowerWorkspaceState`: dossier/opened tabs, pins/citations, graph reveals, calculations, policy and loan terms, signature, save/dirty state, and snapshots.
- `GameState`: current screen/borrower/tab/document, timer start, sound/motion settings, seal state, and borrower state dictionary.

### Borrower fixture summary

All values in this table are hardcoded prototype fixtures and are not approved production truth.

| ID | Borrower / enterprise | Request | Monthly income | Expenses | Existing debt | Remaining | Score | Collateral |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `elara` | Elara Vance / Silverleaf Enchanted Looms | 110 G | 62 G | 28 G | 10 G | 24 G | 725 | 150 G |
| `rowan` | Rowan Thorne / Thorne Deep-Delve Mining | 140 G | 85 G | 42 G | 15 G | 28 G | 680 | 200 G |
| `mira` | Mira Selwyn / Selwyn Apothecary & Botanicals | 95 G | 58 G | 25 G | 7 G | 26 G | 740 | 130 G |
| `cassian` | Cassian Vane / Vane Astrolabe & Chrono-Glass | 120 G | 68 G | 30 G | 8 G | 30 G | 760 | 160 G |
| `lyra` | Lyra Pendelton / Pendelton Precision Horology | 85 G | 54 G | 20 G | 4 G | 30 G | 790 | 120 G |
| `dorian` | Dorian Blackwood / Blackwood Alchemical Freight | 100 G | 56 G | 31 G | 12 G | 13 G | 585 | 40 G |

The six requests total 650 G against the 400 G reserve. Each borrower has exactly seven documents (42 total). Each document carries a stable ID, reference number and cross-links. Monthly Records contains six source rows per borrower. Every relationship edge points back to a source document ID and reference.

### Policy and scenario truth

The local published policy contains:

1. a 400 G portfolio cap, request cap, 5–20% integer annual rate, and 3/6/9-month terms;
2. prohibited routes to Nocturne Factoring Syndicate (`ORG-NFS-13`, `AC-713K`, `VAULT-713-K`) and Borgin & DarkArte Imports (`ORG-BDA-07`, `AC-662X`, `VAULT-662-X`);
3. an active-money-route evidence standard, explicitly rejecting guilt by surname, kinship, guarantees, or cancelled/refunded historical inquiries alone.

The hidden organizer fixture classifies Rowan and Lyra as prohibited-route cases, Mira as a red herring/eligible case, Elara and Cassian as clean underwriting cases, and Dorian as a thin-margin/income-discrepancy case. This answer key is shipped in the client bundle even though normal UI access is disabled. It **must move server-side** before a real competition because a participant can inspect JavaScript/source maps.

Round 1 references such as `ARC-R1-011` and `ARC-R1-002` are hardcoded narrative references inside the Round 2 fixtures. No Round 1 API or state is read. Round 3 receives no actual output; the locally sealed receipt is only an intended future handoff artifact.

## 4. Complete financial and gameplay logic

### What the frontend actually calculates

| Behavior | Exact local rule | Authority |
|---|---|---|
| Remaining income shown in fixtures | hardcoded fixture field; intended semantic is income − expenses − existing debt | Mock display |
| Review status | saved snapshot → Approved/Rejected; otherwise any touched work → In progress; otherwise Not reviewed | Local UI |
| Total allocated | sum of allocations in saved Approved snapshots | Local preview |
| Remaining treasury | `max(0, 400 - totalAllocated)` | Local preview |
| Over budget | `max(0, totalAllocated - 400)` | Local preview |
| Per-borrower allocation | whole-number syntax, 0..requested; an approval requires >0 | Local validation |
| Rate | integer 5..20%, explicitly confirmed | Local validation |
| Term | exactly 3, 6 or 9 months | Local validation |
| Final seal | all six reviewed, total ≤400, none above request | Local validation |
| Relationship graph | static nodes/edges and locally revealed IDs | Mock data |

### What the frontend does not calculate

FCF, maximum payment, payment burden, PD, LGD, LTV, ECL, expected net profit, interest charge, repayment schedule, affordability, and policy eligibility are **not** calculated or validated. Their eight fields are manual text entries. The code contains no authoritative formulas, rounding rules, thresholds, or scoring weights. Consequently, the UI may display arbitrary manual values. A backend implementation must define Decimal formulas, units, rounding, allowed ranges, and authoritative policy decisions rather than infer rules from this UI.

### Timers, animations, transitions and sound

- Round timer: 45 minutes from the first local initialization; persisted start time; one-second display interval; zero produces an informational overlay only.
- Rate dial: no countdown or expiry; 5–20 in one-point increments, with keyboard arrows and an explicit lock.
- Slip seal: full/short CSS seal press variants; the first full sequence marker is local state.
- Treasury seal: 420 ms local animation before receipt.
- Dossier document/lens, map ink/rail/coin, folder, modal, hover and screen transitions: CSS/client animations; reduced-motion setting suppresses or shortens effects where implemented.
- Audio: `lib/soundEffects.ts` creates short synthesized Web Audio cues on user interactions. There are no downloaded audio assets. Sound is muted by default.

## 5. State management and persistence

There is no context provider, reducer, Redux/Zustand store, or server cache in the replacement. `round-two-replacement.tsx` owns one `useState<GameState>` tree and passes state/handlers down as props.

### Persisted state

The entire `GameState` is JSON-serialized to localStorage under `gringotts_credit_council_r2_restructured_v1` after hydration. On load, stored borrower objects are merged with fresh defaults for compatibility. Persisted items include:

- current screen and active borrower/tab/document;
- each borrower's opened documents, pins, citations and Why notes;
- revealed relationship nodes;
- manual calculations and recheck flags;
- compliance, rate/lock, term, allocation/rejection and signature;
- draft/save/snapshot data;
- timer start, sound and reduced-motion preferences;
- final local seal timestamp/reference.

The Council presentation convenience `finquest:r2:last-opened-borrower` is in sessionStorage. Compare mode, lens visibility, search, graph filters, open modals/drawers, inspector selection, and transient animations are component-local and reset on navigation/reload.

### Lifecycle behavior

- Fresh browser storage starts at Briefing with Elara active and Loan Petition opened.
- Navigation persists automatically.
- Each substantive decision edit updates an HH:MM draft marker and marks a previously saved slip dirty.
- Reload restores the local browser copy; it does not fetch team state.
- Reset replaces all data and restarts the 45-minute timer.
- Timer expiry does not freeze or submit.
- Portfolio seal makes the local prototype read-only but can be removed by clearing/resetting browser storage.
- There is no cross-device, cross-tab conflict, revision, retry, offline queue, authorization, or team isolation.

For competition deployment, all material state must be keyed by authenticated team and round, server-authoritative, revisioned, audited, and checked against release/deadline state.

## 6. Feature-by-feature backend handover matrix

| Screen / feature | User action | Frontend file / handler | Current data source / behavior | Required input and output fields | Existing API/service | Future backend responsibility | Validation / authorization / persistence needs | Integration status |
|---|---|---|---|---|---|---|---|---|
| Round entry | Open `/round-2` | page + replacement entry | Starts/restores local prototype | team, round, release, deadline; bootstrap state | Existing app guards; old `GET /round-2/scenario` | Serve authorized scenario and session | auth, team, round release, content version | BACKEND REQUIRED |
| Mission briefing | Enter Council | `BriefingScreen` / `handleEnterCouncil` | local screen change | acknowledgement/session start | None in replacement | Start or resume official session | idempotent session start, official clock | BACKEND REQUIRED |
| Round timer | Observe expiry | `TopBar` interval | local 45-minute display | official start/deadline/status | Existing competition bootstrap may have round time; unused here | Return and enforce deadline | server time, pause/extension, tamper resistance | UI-ONLY |
| Borrower list | Open folder | Council / `handleSelectBorrowerFromCouncil` | six hardcoded fixtures | borrower IDs, display summary, access state | Old `GET /round-2/scenario` | Supply published borrowers | hide private answers, content version | BACKEND REQUIRED |
| Dossier | Open document | Dossier / `handleSelectDossierTab` | hardcoded documents | document metadata/content and view receipt | Old treasury document/comparison/history APIs exist but shapes differ | Serve authorized document | team access, signed assets, audit/read receipt | BACKEND REQUIRED |
| Evidence pin | Pin/unpin | `handleTogglePinDoc` | local ID array | borrower, document, selected flag | Old notes/evidence APIs exist, no direct equivalent | Persist team evidence workspace | document ownership, revision | BACKEND REQUIRED |
| Compare | Pick second document | Dossier local state | two local documents | two IDs and comparison payload | `GET /treasury/borrowers/{key}/comparisons` exists | Supply safe comparison if required | no hidden-answer leakage | EXISTING API, ADAPTER REQUIRED |
| Examination Lens | Reveal fine print | Dossier local toggle | client fixture includes fine print | document ID and released detail | No matching replacement call | Return only participant-visible fine print | content release, audit optional | BACKEND REQUIRED |
| Monthly cash flow | View bars | Dossier render | six hardcoded rows | month/cash in/out/debt/closing balance | Old document/history APIs may supply data | Provide authoritative records | Decimal units and content version | BACKEND REQUIRED |
| Relationship map | Search/filter/reveal | Map handlers | static graph and local reveal set | nodes, edges, source refs, status | `GET /treasury/relationships` exists | Provide authorized graph/evidence | redact hidden nodes, team progress | EXISTING API, ADAPTER REQUIRED |
| Edge evidence | Open/pin/cite source | Map actions | local source doc ID | edge/document/citation/Why | treasury documents/notes APIs exist | Validate cited evidence | evidence belongs to released content/team | ADAPTER REQUIRED |
| Manual matrix | Enter eight values | `handleUpdateCalculation` | arbitrary strings | named metrics, Decimal values/units, revision | `POST /treasury/analysis/calculate` exists | Calculate/validate authoritative outputs | ranges, Decimal rounding, server formulas | BACKEND REQUIRED |
| Recheck flags | Toggle | `handleToggleRecheckFlag` | local booleans | metric key, boolean | No exact API | Persist draft annotation | team/revision | BACKEND REQUIRED |
| Compliance | Stamp result | `handleSelectComplianceStamp` | participant-selected local text | decision and cited evidence | No exact call | Evaluate/enforce policy or record participant claim | keep answer truth server-only | BACKEND REQUIRED |
| Interest rate | Select/confirm | rate handlers | local integer 5..20 and lock | annual rate, confirmation time | Draft API can persist allocations only in current contract | Persist and validate terms | bounds, deadline, revision | BACKEND REQUIRED |
| Duration | Select 3/6/9 | `handleSelectDuration` | local union | duration months | No matching current DTO | Persist terms | allowed terms, revision | BACKEND REQUIRED |
| Allocation/reject | Enter amount | allocation/reject handlers | local integer/request checks | borrower, allocation, rejected | Existing `PUT /round-2/draft` accepts allocation map | Persist authoritative draft | treasury/request cap, Decimal, concurrency | EXISTING API, CONTRACT EXTENSION REQUIRED |
| Signature | Enter/apply team label | `handleUpdateSignature` | local string | signer identity/display | No exact API | Derive signer from auth; record attestation | never trust arbitrary client identity | BACKEND REQUIRED |
| Save slip | Seal borrower decision | `handleSaveSlip` | creates local snapshot/record | complete decision, evidence, expected revision | Existing draft API | Save versioned team decision | validation, ownership, conflict 409, audit | BACKEND REQUIRED |
| Treasury summary | Review portfolio | Treasury render | sums local saved approvals | authoritative draft/validation | Existing scenario/draft/contract APIs | Return authoritative totals/errors | Decimal and concurrent team state | ADAPTER REQUIRED |
| Edit saved slip | Reopen | Treasury / `onEditBorrowerSlip` | edits local record and marks dirty | borrower and revision | Existing draft API | Revision-safe updates before finalization | reject edits after final contract | BACKEND REQUIRED |
| Final portfolio | Confirm seal | `handleSealPortfolio` | creates local fake receipt | expected revision, idempotency key, full decisions | Existing `POST /round-2/finalize`, `GET /round-2/contract` | Validate and atomically finalize | auth, release/deadline, idempotency, immutable audit | EXISTING API, ADAPTER REQUIRED |
| Receipt | View | Treasury modal | local `LOCAL-DEMO` code | contract ID, finalized time, decisions | Existing contract API | Return immutable server receipt | team isolation, no client fabrication | ADAPTER REQUIRED |
| Reset | Confirm reset | `handleResetDemo` | destroys local prototype state | none in production | None | Usually omit or make controlled dev-only reset | admin/dev authorization | LOCAL DEMO ONLY |
| Hidden answers | Keyboard shortcut if flag enabled | entry + TopBar | answer key is bundled client-side | none should reach participant client | None | Store evaluator/scoring truth server-side | strict organizer role, no leakage | SECURITY BLOCKER |

Existing endpoint names are reported only because they are present in `src/lib/api/client.ts`; the replacement does not invoke them. Any shape not already represented by those clients is a proposed future capability, not an implemented API.

## 7. Frontend integration status and test evidence

### Feature status

| Feature | Status |
|---|---|
| Briefing and entry | WORKING FRONTEND |
| Council desk/list and folder navigation | WORKING FRONTEND |
| Seven-tab dossier and cross-links | WORKING FRONTEND |
| Compare, Lens, evidence pinning | WORKING FRONTEND / MOCK-LOCAL ONLY |
| Relationship map/list/search/reveal/inspector | WORKING FRONTEND / MOCK-LOCAL ONLY |
| Matrix inputs, terms, rejection and signature | WORKING FRONTEND / MOCK-LOCAL ONLY |
| Local validation and slip save | WORKING FRONTEND / NOT AUTHORITATIVE |
| Treasury validation, seal and receipt | WORKING FRONTEND / MOCK-LOCAL ONLY |
| Audio and reduced motion | WORKING FRONTEND |
| Existing API-connected Round 2 modules | EXISTING INTEGRATION UNCHANGED, NOT MOUNTED |
| Team persistence, conflicts, immutable finalization | BACKEND REQUIRED |
| Real hidden-answer security | BLOCKED until answers are removed from client bundle |

### Commands and results

- `npm run typecheck` — **PASS**.
- Scoped ESLint on the route, replacement feature, and replacement tests — **PASS**.
- `npm test -- --run` — **PASS: 10 test files, 35 tests**.
- `npm run build` — **PASS** with Next.js 16.4.2; `/round-2` produced as a dynamic App Router route.
- Full `npm run lint` — **FAIL due to three pre-existing, out-of-scope errors** in `src/features/execution/execution-console.tsx` and `src/features/rounds/round-one-workspace.tsx`, plus one pre-existing warning. No replacement file failed lint. These files were not changed because the task forbids Round 1/unrelated edits.

### Browser verification

The replacement was rendered inside the actual Next.js runtime through a temporary isolated QA page, which was removed after verification. The same client component is imported by `/round-2`. Automated navigation covered Briefing → Council → Dossier → Map → Decision → Treasury. Results:

- no browser console errors;
- no root horizontal/vertical overflow at 1366×768, 1440×900, or 1920×1080;
- no root overflow in an 1118×768 content-width simulation matching the existing sidebar shell;
- all seven dossier tabs are visible;
- route production build passes.

Evidence is stored in `Finquest_Frontend/frontend/artifacts/round-two-replacement/`, including `browser-audit.json` and eight screenshots. An authenticated traversal of the protected route itself remains **NOT VERIFIED** because no participant account/session was used.

### Start and open

```powershell
cd C:\Users\User\Desktop\coders-cup-finquest\Finquest_Frontend\frontend
npm run dev
```

Open `http://localhost:3000/round-2` and sign in with an authorized participant account when redirected. Existing participant route guards and release controls still apply.

## 8. Prioritized future backend implementation checklist

1. Remove organizer answers and scoring truth from the participant bundle; serve only role-authorized evaluation data.
2. Define one published, versioned Round 2 scenario DTO that maps the six borrower profiles, 42 documents, monthly records, graph nodes/edges, policy and release metadata to the new UI.
3. Decide whether these prototype fixture values become official content; do not assume they are production truth.
4. Add an adapter between the new `GameState` concepts and the existing scenario/draft/contract services instead of deleting the established API workflow.
5. Make round start/deadline server-authoritative, including pause, extension, expiry enforcement, and clock-skew handling.
6. Store per-team, per-borrower draft state with expected revision; return 409 conflicts and the latest server record.
7. Define Decimal financial inputs/outputs, units, rounding, formulas and bounds for FCF, maximum payment, burden, PD, LGD, LTV, ECL, expected profit, interest and repayment. Decide which are participant inputs versus calculated results.
8. Define authoritative policy eligibility and evidence requirements. Never expose restricted-route answer truth before judging/release.
9. Persist document reads, evidence pins/citations, map reveals and Why notes only where gameplay actually requires it; validate every referenced document belongs to the released scenario.
10. Extend the draft contract to include rate, term, rejection, compliance claim, evidence, signature/attestation, and borrower-level decisions if those are approved requirements.
11. Enforce request limits, 400 G portfolio limit, valid borrowers, allowed terms/rates, deadline, and team ownership server-side. Client validation remains convenience only.
12. Atomically finalize with expected revision and idempotency key; return an immutable receipt and reject all later edits.
13. Derive signer identity from Supabase Auth/team membership rather than trusting the signature string.
14. Define the Round 3 handoff DTO from the finalized server contract; do not use the local `LOCAL-DEMO` receipt.
15. Define error contracts for unauthorized, locked, expired, invalid evidence, validation failure, revision conflict, already finalized, and temporary outage states, then map them into the new visual system.
16. Add authenticated route E2E tests, refresh/retry tests, two-member conflict tests, cross-team isolation tests, locked-round tests, and finalization idempotency tests.
17. Run representative browser and API load tests before claiming 60–70-team capacity.

## Final handover verdict

The requested frontend replacement is integrated, statically and visually verified, and production-build compatible. It is ready for a separate backend integration phase. It is **not competition-authoritative** until the mock scenario, local timer/state, manual calculations, hidden answer key, and local final receipt are replaced or adapted to secure server-backed contracts.
