# THE HOLLOW LEDGER: VAULT ZERO PROTOCOL
## UI/UX Design System & Interaction Specification

**Document status:** Design baseline v1.0 — proposed for implementation  
**Product:** Team-based wizarding-bank Data Science + FinTech investigation  
**Design owner:** Product / UI / Frontend  
**Related source of truth:** `plan_v2.md`  
**Frontend:** Next.js + React  
**Backend:** Python + FastAPI  
**Event deployment:** Offline-first local network (LAN)

---

## 1. Purpose and authority

This document defines the interface and experience rules for **The Hollow Ledger: Vault Zero Protocol**. It is intended for UI designers, frontend developers, motion designers, asset creators, organizers, and AI coding agents. It must be specific enough that separate people can build screens without inventing a new palette, component style, animation, or interaction pattern on every page.

It is a UI/UX specification, not a replacement for `plan_v2.md`. The product plan remains the source of truth for story, gameplay, backend authority, data, scoring, and hosting. When a story or gameplay rule is still undecided, this document marks it as a decision to finalize rather than silently inventing a plot answer.

### Non-negotiable rules

1. **The story is an atmosphere and a clue-delivery system, not a video-only experience.** The investigation itself stays interactive.
2. **The backend owns game truth.** The frontend may animate a confirmed result, but it must never award a clue, score, financial change, or round transition on its own.
3. **Analytical work wins over decoration.** Tables, graphs, labels, metrics, and forms must remain easy to read during time pressure.
4. **The interface must work without internet, sound, video playback, or an external AI service.** Essential assets are served locally.
5. **No gratuitous neon.** Use restrained antique gold, deep forest green, soot-dark stone, and warm parchment. Avoid the generic purple/cyan AI-dashboard look.
6. **Do not communicate state with color alone.** Include a status label, icon/shape, or explanatory text.
7. **One shared design system.** Do not create one-off button, border, card, badge, or animation styles for individual rounds.

---

## 2. Product experience and visual direction

### 2.1 Design concept

**“A discreet investigative office hidden inside an ancient bank.”** The interface should feel like modern, precise investigation tools housed in an old magical institution: dark stone and aged timber in the shell, green enamel details, engraved bronze hardware, warm paper for evidence documents, and restrained gold only where attention or confirmed progress is important.

The visual reference is the *mood* of old vault architecture, banking ledgers, brass instruments, wax seals, and underground maps—not a collage of movie screenshots or copied franchise assets.

### 2.2 Visual hierarchy

- **Primary environment:** soot and charcoal-green surfaces.
- **Institutional identity:** dark forest green and aged brass.
- **Important action / confirmed discovery:** antique gold.
- **Evidence documents:** warm parchment panels with dark ink text.
- **Analytical data:** clean dark tables, clear typography, straight grid lines, and restrained chart colors.
- **Warnings:** muted amber; reserve warm red for confirmed high-risk or destructive states.
- **Atmosphere:** subtle texture and carefully placed artwork—not perpetual particles or glowing everything.

### 2.3 Color balance

Use this approximate balance across the product, not as a mathematical requirement for every screen:

- **70%** dark stone / charcoal surfaces.
- **18%** dark forest / muted green accents.
- **10%** parchment / warm neutral documentation areas.
- **2%** antique gold emphasis.

Gold should feel valuable because it is uncommon. If every border, icon, heading, card, and button glows gold, the interface loses hierarchy.

### 2.4 What to avoid

- Neon purple, bright cyan, rainbow gradients, or saturated electric blue as the core palette.
- Glassmorphism that reduces text contrast or makes panels hard to distinguish.
- Thick gold outlines around every card.
- Constant shimmer, floating particles, cursor trails, or animated backgrounds.
- Full-screen cinematic scenes between every click.
- Low-contrast small gold text on a light parchment background.
- All-caps body copy, overly ornate fonts in tables, and decorative typewriter fonts for data.
- A fantasy wallpaper behind dense analytical tables.
- Fake live states such as “Vault systems online” unless the relevant backend health check actually passed.

---

## 3. Color system — canonical tokens

All colors must be implemented as shared CSS custom properties. Components must consume tokens rather than hard-coded one-off hex values. Hex values below are the canonical starting palette; a designer may propose a change, but changes must be applied centrally and checked for contrast before implementation.

### 3.1 Foundation and surfaces

| Token | Hex | Use |
|---|---|---|
| `--hl-void` | `#090C0A` | Cinematic black, deep page recesses, full-screen opening background |
| `--hl-bg` | `#0D110E` | Main application background |
| `--hl-bg-raised` | `#111712` | Main workspace behind cards |
| `--hl-surface-1` | `#141A15` | Default panel, side navigation, modal base |
| `--hl-surface-2` | `#1B231D` | Raised card, selected workspace section, input background |
| `--hl-surface-3` | `#242E26` | Hovered row, expanded subsection, nested card |
| `--hl-surface-green` | `#18261D` | Selected navigation item, confirmed/active context background |
| `--hl-border-subtle` | `#303A31` | Decorative divider that is not the only control boundary |
| `--hl-border` | `#465346` | Standard panel border and table separators |
| `--hl-border-strong` | `#667563` | Input/control boundaries and high-visibility separators |
| `--hl-overlay` | `#050705` | Modal scrim; use 68–76% opacity, not an opaque flat panel |

### 3.2 Text colors on dark surfaces

| Token | Hex | Use |
|---|---|---|
| `--hl-text-primary` | `#F1EBDD` | Main body copy, important values, headings on dark surfaces |
| `--hl-text-secondary` | `#C2C5B8` | Supporting text, descriptions, secondary table values |
| `--hl-text-muted` | `#98A092` | Timestamps, helper labels, metadata when not essential to comprehension |
| `--hl-text-disabled` | `#848B81` | Disabled control copy only; never use for required instructions |
| `--hl-text-inverse` | `#171B16` | Text on gold or pale primary-action surfaces |

Never set long paragraphs in muted text. Any information needed to complete a task must use `--hl-text-primary` or `--hl-text-secondary`.

### 3.3 Brand and world-building colors

| Token | Hex | Use |
|---|---|---|
| `--hl-forest-950` | `#102319` | Deep green artwork, cinematic accents |
| `--hl-forest-900` | `#173426` | Strong institutional green |
| `--hl-forest-800` | `#244A36` | Secondary button, selected control, map area |
| `--hl-forest-700` | `#305B42` | Hover state for forest buttons; limited emphasis |
| `--hl-fern` | `#7CA98A` | Secondary map markers, subtle green chart series |
| `--hl-gold` | `#D8B974` | Primary CTA, selected marker, current step, confirmed route |
| `--hl-gold-deep` | `#C8A45D` | Secondary gold line, quiet badge, decorative icon |
| `--hl-gold-pale` | `#F2D28A` | Keyboard focus ring and small high-emphasis highlights |
| `--hl-bronze` | `#8A7045` | Non-interactive metal details, dividers, engraved motif |

**Gold usage rule:** gold is a high-value emphasis color, not a background color for whole screens. Use `--hl-gold` for the primary action or confirmed discovery; use `--hl-gold-deep` for minor ornaments. Use bronze for illustration details, not small essential text.

### 3.4 Parchment and evidence-document colors

| Token | Hex | Use |
|---|---|---|
| `--hl-paper` | `#EDE2CB` | Main evidence sheet / dossier surface |
| `--hl-paper-light` | `#F7F0E2` | Raised paper panel, document inset |
| `--hl-paper-aged` | `#D8C8A9` | Document edge, aged paper divider, inactive paper tab |
| `--hl-paper-shadow` | `#B8A786` | Illustration shadow only; not small text |
| `--hl-ink` | `#292A23` | Primary text on parchment |
| `--hl-ink-secondary` | `#45463C` | Secondary text on parchment |
| `--hl-ink-muted` | `#59584E` | Nonessential metadata on parchment |

Parchment is for selected documents, clue cards, briefing notes, and limited story content. The full task workspace remains dark so that charts, filters, and tables retain a consistent environment. Do not put gold body text on parchment.

### 3.5 Semantic states

Every semantic state requires a color, a text label, and a familiar icon or shape. These colors are for the *meaning* of the state and must remain consistent throughout the app.

| State | Foreground token / hex | Background token / hex | Example label |
|---|---|---|---|
| Success / accepted | `--hl-success` / `#A3D2AE` | `--hl-success-bg` / `#1A2B20` | `Accepted`, `Verified`, `Saved` |
| Warning / uncertain | `--hl-warning` / `#F1C27B` | `--hl-warning-bg` / `#302719` | `Review required`, `At risk`, `Estimated` |
| Critical / confirmed threat | `--hl-danger` / `#F0A096` | `--hl-danger-bg` / `#35211F` | `Critical`, `Confirmed anomaly`, `Action blocked` |
| Information / neutral system note | `--hl-info` / `#B0D2E1` | `--hl-info-bg` / `#1C2A31` | `Information`, `Awaiting response` |

Implementation values:

```css
:root {
  --hl-success: #A3D2AE;
  --hl-success-bg: #1A2B20;
  --hl-warning: #F1C27B;
  --hl-warning-bg: #302719;
  --hl-danger: #F0A096;
  --hl-danger-bg: #35211F;
  --hl-info: #B0D2E1;
  --hl-info-bg: #1C2A31;
}
```

A suspicious record is not automatically a confirmed fraud case. Use `Review required` / amber until evidence confirms the classification. Reserve danger/red for high-risk, confirmed findings, an action that is rejected, or a genuinely critical system problem.

### 3.6 Focus, selection, and interaction states

| Token | Hex | Use |
|---|---|---|
| `--hl-focus` | `#F2D28A` | Visible keyboard focus ring, 2–3px |
| `--hl-selection-bg` | `#2B3A2D` | Selected table row / selected node background |
| `--hl-selection-edge` | `#D8B974` | 3px left rail or outline for selected item |
| `--hl-hover-overlay` | `rgba(216, 185, 116, 0.07)` | Quiet hover fill on interactive dark surfaces |
| `--hl-pressed-overlay` | `rgba(216, 185, 116, 0.12)` | Pressed state for non-primary controls |
| `--hl-disabled-bg` | `#20251F` | Disabled button/control background |

Do not remove outlines to make the UI look cleaner. Hover, keyboard focus, selected, and disabled states must be visually different. A focus ring may sit outside the border and must not be clipped by the card.

### 3.7 Chart palette

Chart colors are consistent across all rounds. Use them in this order where multiple series are needed; the mapping should stay stable between charts.

| Series | Hex | Suggested meaning |
|---|---|---|
| Series A | `#B0D2E1` | Historical / baseline / reference |
| Series B | `#A3D2AE` | Verified / healthy |
| Series C | `#F1C27B` | Estimated / at-risk |
| Series D | `#F0A096` | Confirmed anomaly / loss exposure |
| Series E | `#D8B974` | Selected / target / discovered path |
| Series F | `#A8B6A7` | Secondary comparison |

Chart rules:

- Always include a legend or direct label when more than one series appears.
- Use line dashes, marker shapes, or direct labels in addition to color where two series could be confused.
- Do not use red and green as the only difference between two classes.
- Avoid gradients beneath every line. Use transparent area fill only when it explains magnitude and does not obscure overlaps.
- Do not truncate axes deceptively. Show units, date ranges, and any non-zero baseline explicitly.
- Empty chart state must explain what data is missing; do not render decorative fake values.

### 3.8 Underground-map colors

| Map item | Color | Additional distinction |
|---|---|---|
| Unvisited / unknown node | `--hl-border-strong` | Hollow circle, `Unknown` label |
| Locked node | `--hl-text-muted` at 45–55% opacity | Lock icon and noninteractive state |
| Discovered node | `--hl-paper` | Solid dot and `Discovered` label |
| Selected node | `--hl-gold` | Outer ring and visible selected label |
| Account node | `#91B9A0` | Circle + account icon |
| Transaction node | `--hl-gold` | Diamond + transaction icon |
| Identity node | `--hl-info` | Hexagon or person icon |
| Vault / physical location | `--hl-paper` | Square/arched-vault icon |
| Suspected route | `--hl-warning` | Dashed edge + `Suspected` state |
| Confirmed route | `--hl-gold` | Solid edge + `Verified path` state |
| Confirmed compromised path | `--hl-danger` | Double/dashed edge + `Compromised` label |

Graph meaning is not a guilt verdict. A node or edge highlighted because it shares a signal should be labelled as a *lead* until ground-truth evidence warrants a stronger label.

### 3.9 Color contrast policy

Target **WCAG 2.2 AA** for normal text, large text, and interactive controls. As a baseline, normal text needs at least 4.5:1 contrast, and large text needs at least 3:1. Recheck actual rendered combinations—not just individual palette swatches—especially tooltips, chart labels, disabled-looking controls, overlays, and text over images. Source: [W3C Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/wcag/).

---

## 4. Typography system

### 4.1 Font roles

| Role | Preferred face | Fallback | Where to use |
|---|---|---|---|
| Display / chapter title | `Cinzel` (self-hosted only after license review) | `Georgia`, `Times New Roman`, serif | Opening title, round name, major story reveal |
| Editorial / dossier heading | `Cormorant Garamond` (optional local asset) | `Georgia`, serif | Selected parchment documents only |
| Interface / body | `Inter` (self-hosted licensed asset) | `system-ui`, `Segoe UI`, Arial, sans-serif | Navigation, instructions, form labels, all standard content |
| Data / identifiers | `IBM Plex Mono` (self-hosted licensed asset) | `ui-monospace`, `Consolas`, monospace | IDs, transaction references, metric numbers, timer |

Fonts must be stored locally for offline operation. Do not depend on Google Fonts or any remote font request during the event. If licensed font files are not ready, use the system fallbacks rather than delaying the MVP.

### 4.2 Type scale

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| `display-xl` | 44 / 52 px | 500–600 | Opening title / final reveal only |
| `display-lg` | 36 / 44 px | 500–600 | Main story scene heading |
| `h1` | 30 / 38 px | 600 | Screen heading |
| `h2` | 24 / 32 px | 600 | Major section heading |
| `h3` | 18 / 26 px | 600 | Card heading / task section |
| `h4` | 15 / 22 px | 600 | Compact panel heading |
| `body-lg` | 16 / 24 px | 400 | Mission intro / important explanation |
| `body` | 14 / 22 px | 400 | Standard copy, form labels |
| `body-sm` | 13 / 19 px | 400 | Table content and secondary explanations |
| `caption` | 12 / 16 px | 500 | Metadata, timestamps, unit labels |
| `micro-label` | 11 / 14 px | 600 | Short uppercase category label, sparse use only |
| `metric-xl` | 28 / 34 px | 600 | Large balance or bank metric |
| `metric` | 18 / 24 px | 600 | Compact metric |
| `code` | 13 / 19 px | 500 | Transaction and account identifiers |

**Rules:**

- Do not use a display serif for tables, graphs, labels, button text, or numbers.
- Avoid text smaller than 12px for important UI. Dense tables may use 13px, but do not shrink further to fit more columns; allow horizontal scrolling or a column chooser.
- Use tabular numerals for timers, balances, percentages, score, and transaction values so they do not jump horizontally while changing.
- Use title case for headings; use sentence case for buttons and form labels. Reserve all-caps for short institutional labels like `GRINGOTTS INVESTIGATION DIVISION`.
- Long instructions should be left-aligned, with a comfortable line length around 55–85 characters.

---

## 5. Spacing, shape, borders, and depth

### 5.1 Spacing scale

Use multiples of 4px. Standard tokens:

| Token | Value | Typical use |
|---|---:|---|
| `space-1` | 4px | Icon/text gap, tiny inner offset |
| `space-2` | 8px | Compact control gap |
| `space-3` | 12px | Form rows, badge padding |
| `space-4` | 16px | Standard card padding / content gap |
| `space-5` | 20px | Medium section gap |
| `space-6` | 24px | Card-to-card gap |
| `space-8` | 32px | Major section gap |
| `space-10` | 40px | Screen subsection separation |
| `space-12` | 48px | Large composition separation |
| `space-16` | 64px | Cinematic negative space / opening composition |

### 5.2 Corner-radius scale

| Token | Value | Use |
|---|---:|---|
| `radius-sm` | 4px | Tiny tags and dense table controls |
| `radius-control` | 7px | Inputs, buttons, segmented controls |
| `radius-card` | 10px | Standard card and panel |
| `radius-modal` | 14px | Dialogs and large drawers |
| `radius-pill` | 999px | Status chips only; do not turn every control into a pill |

### 5.3 Borders and shadows

- Standard card border: `1px solid var(--hl-border)`.
- Interactive control border: `1px solid var(--hl-border-strong)`.
- Selected item: gold left rail or 2px outline, not a thick gold frame around the entire page.
- Dividers: `1px solid var(--hl-border-subtle)`.
- Default cards use minimal shadow. Use `0 8px 24px rgba(0,0,0,.22)` only for floating menus, modals, and drawers.
- Parchment evidence sheets may use a warm inner border and a soft shadow, but not a fake torn edge on every panel.
- Avoid strong outer glows on ordinary cards. Use a glow only for a confirmed clue reveal and keep it brief.

### 5.4 Texture policy

- The global background may use a static stone/ink texture with **2–4% effective opacity**.
- Dossiers may use a restrained paper grain, never strong stains behind text.
- Decorative lines may borrow from ledger grids and engraved brass instruments.
- Texture assets must be local, lightweight, and decorative; the UI remains fully usable with them removed.

---

## 6. Layout and responsive behavior

### 6.1 Target viewport

The official target is a laptop browser at **1366×768 or larger**. The interface must also work at 1280×720 and 1440×900. It should degrade gracefully at 1024px width, but the event should not rely on mobile screens for the main investigative tasks.

### 6.2 App shell dimensions

| Element | Desktop default |
|---|---:|
| Top application bar | 64px high |
| Left navigation | 216px wide; collapsible to 64px |
| Mission/status strip | 52–64px high when present |
| Main content gutter | 24px |
| Main card gap | 16px |
| Standard card padding | 16px |
| Right evidence drawer | 360px wide; may expand to 440px |
| Minimum interactive target | 44×44px where practical |

Use `min-height: 100dvh`. The main task area may scroll independently only when needed; do not trap keyboard users in a scroll region without a clear focus order.

### 6.3 Breakpoints

| Breakpoint | Layout behavior |
|---|---|
| `xl` ≥ 1440px | Full navigation, status strip, main workspace, optional right evidence drawer |
| `lg` 1280–1439px | Full navigation; evidence drawer defaults closed unless requested |
| `md` 1024–1279px | Collapsed icon navigation; hide secondary dashboard cards; map opens as a drawer/tab |
| `sm` 768–1023px | Single-column task flow; persistent top timer; dense table has its own horizontal scroll |
| `< 768px` | Basic access and read-only results supported; show a message that full event tasks are designed for laptops |

### 6.4 Persistent shell

The shell contains:

- **Top bar:** product/department mark, team code/name, current round, connection state, help, and session menu.
- **Navigation rail:** Mission Control, Current Investigation, Underground Map, Evidence Log, Bank State, Results (only when released).
- **Round/status strip:** round label, server-authoritative remaining time, submission status, and a compact Ninth Bell progress indicator.
- **Main workspace:** screen-specific content.
- **Contextual drawer:** record details, selected clue, or helper explanation. It must not cover the main Submit button or keyboard focus.

The map is always one click away, but it does not need to occupy one third of the screen on every task. On the Mission Control landing screen, show a map preview; during data analysis, give the table/graph enough width and open the full map on demand.

---

## 7. Information architecture and navigation

### 7.1 Participant routes

Recommended route responsibilities (exact file names may change):

- `/join` — Team code, validation, and connection readiness.
- `/opening` — Opening scene and briefing, entered only when the event state requires it.
- `/game` — Main Mission Control shell and current team state.
- `/game/investigation` — Current round's analytical workspace.
- `/game/map` — Interactive underground map and evidence nodes.
- `/game/evidence` — Discovered clues, documents, and story log.
- `/game/bank` — Financial state and action history.
- `/results` — Team results and leaderboard only when released.
- `/offline` or a shared error state — Connection recovery and local server status explanation.

The app should restore the correct place from backend state after refresh. Do not route every refresh back to the opening cinematic.

### 7.2 Organizer routes

- `/organizer/login` — Organizer authentication.
- `/organizer` — Event overview and system health.
- `/organizer/rounds` — Round start/pause/resume/end controls.
- `/organizer/teams` — Team connectivity, round state, and submission status.
- `/organizer/submissions` — Review and troubleshoot accepted/rejected submissions.
- `/organizer/results` — Scoring state and result release.
- `/organizer/settings` — Approved event settings, with destructive actions protected.

The organizer area is role-protected by the backend, not merely hidden by frontend navigation.

---

## 8. Screen-by-screen specification

### 8.1 Screen A — Join and connection readiness

**Purpose:** Get each team into the right event session without confusion or data leakage.

**Layout:** Dark uncluttered center panel, a restrained engraved emblem/ledger illustration, title, team-code field, Continue button, and a small connection-status row.

**Content:**
- Title: `Enter the Investigation`
- Description: `Use the team code provided by the organizers.`
- Input label: `Team code`
- Primary action: `Join investigation`
- Secondary status: `Connecting to local event server…` / `Connected to event server`
- Optional team-name confirmation if the backend returns it.

**Behavior and states:**

| State | UI behavior |
|---|---|
| Idle | Empty code field; primary CTA available only when input is non-empty |
| Submitting | Button shows a small spinner and `Checking code…`; prevent double submission |
| Valid | Show team name/code confirmation and move to the event's actual current state |
| Invalid | Inline error under the field: `That code wasn't recognised. Check the code and try again.` |
| Already joined | Resume existing team session rather than create duplicate state |
| Server unavailable | Show `The event server cannot be reached on this network.` with a Retry action and short LAN troubleshooting hint |
| Round already in progress | Do not replay all previous scenes; enter the current permitted state after sync |

**Interaction rules:**
- Pressing Enter submits the code.
- Keep the field keyboard accessible and visibly focused.
- Do not reveal another team's name, state, progress, or score.
- Do not put the user's code in a URL query string.

### 8.2 Screen B — Opening cinematic and briefing

**Purpose:** Establish Gringotts, the corrupted ledger, and the Ninth Bell deadline in a short shared experience.

**Recommended sequence:**
1. `GRINGOTTS CENTRAL LEDGER` appears against a dark stone/ink field.
2. A few ledger entries arrive; one is marked as settled, but the linked balance fails reconciliation.
3. A loan is marked repaid without sufficient supporting evidence.
4. A verified-looking identity has a suspicious repeated signal.
5. Nine engraved bell marks appear, with the ninth still inactive.
6. The team receives the official mission briefing and enters Mission Control.

**Timing:** Target approximately 2 minutes for the cinematic itself, within a 5-minute opening/briefing block. Essential text and timers must remain real HTML UI—not burned into the video file. The organizer should start the opening after check-in/connection readiness so teams do not see different moments because they joined late.

**Playback controls:**
- Start muted or require an explicit sound interaction; sound must never be required to understand the story.
- Provide captions/subtitles and a visible Mute control.
- Skip policy is controlled by the organizer. If skipping is permitted, show `Skip scene` discreetly after a brief opening beat.
- Provide a static poster/background fallback when video fails.
- Once the scene is marked complete in backend state, a refresh must not replay it automatically.

**Motion:** use fade-ins and slow camera movement inside the video, not 3D camera movement across the entire application. Keep a coded no-video opening fallback with the same story text and event timing.

### 8.3 Screen C — Mission Control

**Purpose:** Show the team's current position in the investigation and provide fast access to the next useful action.

**Recommended composition:**

- Header/status strip at top.
- Left column: `Current Mission` panel with task summary, required evidence, and one primary CTA.
- Center: underground map preview with discovered/locked nodes and a `Open full map` link.
- Right column: `Bank State` summary with 3–4 meaningful indicators and `Evidence Log` preview.
- Lower section: recent event/activity list (not a chat feed).

**Do not show every metric at maximum size.** The Mission Control screen is a quick orientation view, not a wall of gauges. Use full-detail metrics on the Bank State screen and analytical tools inside the active round.

**Mission card content:**
- Round number and name.
- One-sentence objective.
- Progress such as `Evidence 2 of 4` only if the backend defines a real count.
- Submission state: `Not submitted`, `Draft`, `Submitted`, `Accepted`, `Needs revision`, or `Round closed`.
- CTA: `Continue investigation` or `Review result` depending on current state.

**Bank indicators:** show exact values and units if available. Every metric needs a short tooltip or info affordance. Keep `Liquidity`, `Capital`, `Customer confidence`, `Fraud exposure`, and `Payment capacity` distinct. Do not merge them into one vague `Bank health` score without an explicit definition.

### 8.4 Screen D — Investigation workspace

**Purpose:** Let participants analyse the dataset quickly and form evidence-based findings.

**Layout:**
- Screen title + mission objective.
- Short context note and `Data dictionary` / `Rules` buttons.
- Tool row with search, filters, sorting, view switch (Table / Chart / Network where applicable), and `Download CSV` if allowed.
- Main analysis canvas with a table, chart, or network graph.
- Optional right drawer with selected record details and evidence actions.
- Sticky submission bar at the bottom only if it does not obscure table content or keyboard focus.

**Data table defaults:**
- Row height 44px for normal use; compact mode no lower than 36px.
- Sticky table header when the table scrolls.
- Numeric columns right-aligned, dates consistently formatted, IDs in monospace.
- Search and filter chips remain visible while scanning data.
- Selected row uses `--hl-selection-bg` plus gold left rail.
- Hover uses a restrained warm overlay, not a bright gold fill.
- Suspicious rows receive a label/icon and a reason; never mark every candidate in red before the team evaluates it.
- Empty states explain whether no records match a filter or the dataset failed to load.

**Evidence selection:**
- Participants may add selected records to an evidence shortlist.
- Show the selected count and provide `Clear selection`.
- A record detail panel shows source ID, field values, relevant linked records, and a plain-language explanation of why the record appears in the task.
- Any `High risk` label must be derived from approved visible rules or backend-returned state, not an arbitrary frontend guess.

**Submission states:**
- Draft answers are not counted as submitted.
- Validate missing required fields before sending.
- On submit, lock only the submitted form while the request is pending; do not freeze the whole application.
- Confirm success only after the backend response arrives.
- If a request times out, display `We couldn't confirm whether this was saved.` and offer a safe status check/retry using the same idempotency token where supported.

### 8.5 Round 1 — The Ledger of Perfect Borrowers

**Primary task UI:** reconciliation table.

**Required controls:** search by loan/account/transaction reference, field filters, sort by discrepancy/amount/date, compare claimed repayment with supporting transaction, shortlist suspicious records, and a structured answer form.

**Answer form fields:**
- Suspicious loan/record IDs.
- Supporting transaction reference(s).
- Reason category (e.g., missing proof, duplicated reference, mismatch).
- Confidence level if used by scoring.
- Short justification tied to selected evidence.

**After a confirmed finding:** highlight the accepted records; show a persistent clue card; add an entry to the Story Log; reveal a map node only when the backend event includes that unlock. Incorrect/incomplete findings should show what part needs attention and preserve useful work. Never dead-end the story because of one wrong answer.

### 8.6 Round 2 — The Silent Run

**Primary task UI:** financial decision workspace.

**Must show before action:**
- Current liquid reserves and unit.
- Expected withdrawals / withdrawal pressure.
- Capital buffer separately from liquid reserves.
- Payment capacity.
- Customer confidence.
- Fraud exposure and whether it is estimated or confirmed.
- Available action budget/resource constraints.

**Decision cards:**
- Each action shows its name, purpose, cost, eligibility, and known trade-offs.
- Use a radio/checkbox/select control or explicit action button; do not make the entire card's click behavior ambiguous.
- If effect estimates are available, label them `Estimated impact`; after submission, show `Applied result` from the backend.
- Use a confirmation step for meaningful irreversible or high-cost actions.

**After an action:** display a before/after comparison table or compact slope chart. Keep old values briefly visible so the change is explainable. Explain the key consequence in text; don't rely on a gauge needle moving.

### 8.7 Round 3 — Faces Without Shadows

**Primary task UI:** linked-identity/account network plus an equivalent table view.

**Graph behavior:**
- Nodes represent accounts, transactions, identities, or references using the dedicated shape/color mapping in Section 3.8.
- Edges represent known relations; dashed lines represent suspected or unverified relationships.
- Selecting a node highlights its immediate neighbors and opens a details drawer.
- The graph must have an accessible table/list equivalent so the task does not depend on graph vision or mouse precision.
- The legend is always accessible from the graph area.
- Provide `Reset view` and `Fit network` controls.
- Prevent labels from overlapping key nodes where practical; for dense graph sections, cluster or filter rather than shrinking all labels.

**False-positive protection:** show labels like `Shared signal`, `Needs review`, and `Evidence supports link`. Do not label people/identities as criminals just because a shared signal exists. Final classification remains the team's task.

### 8.8 Round 4 — The Descent to Vault Zero

**Primary task UI:** evidence synthesis and route reconstruction.

The map becomes a working evidence model, not just scenery. The user must be able to:
- Inspect each discovered node.
- View linked source records and clues.
- Add or remove a candidate path from their proposed route.
- Distinguish verified evidence from hypotheses.
- Estimate exposure using the provided game rules.
- Submit a concise, structured explanation.

**Map states:** locked, available, selected, investigated, suspected, verified, and compromised. Each state has a label/icon/edge pattern as well as color.

**Unknown/locked data:** do not reveal hidden node names or actual answer information in DOM text, tooltips, page source, or the client data bundle. A locked node may show `Evidence not yet available` without leaking its content.

### 8.9 Round 5 — The Ninth Bell

**Purpose:** Convert the evidence into a constrained final intervention before settlement.

**Layout:** dramatic but practical final panel with a persistent remaining time, a checklist of actions, action budget, selected interventions, impact preview, and final review.

**Checklist categories:**
- Verify records.
- Temporarily hold selected transfers.
- Protect legitimate customer/payment flows.
- Preserve liquidity.
- Escalate unresolved entities.
- Declare remaining uncertainty.

**Final-review step:** before submission, summarize every selected action, its cost, and the major expected trade-off. The final button label should be explicit: `Submit final intervention`. Avoid vague labels such as `Proceed` or `Save` for the final commitment.

**Trade-off communication:** the UI should make clear that freezing everything may protect funds but can harm legitimate customers and payment continuity; allowing all transfers can preserve service but increase fraud exposure. Do not disclose the optimal strategy.

**Settlement result:** only play the confirmed finale after the backend reports settlement completion. Result panels must explain fraud exposure remaining, liquidity/capital condition, payment continuity, and customer impact. The canonical mystery reveal should not rely on a random culprit reveal or on a character guess.

### 8.10 Screen E — Evidence Log

**Purpose:** Let a team revisit evidence already found without needing to replay scenes.

**Structure:** chronologically ordered clues, grouped by round, with source, discovery time, confidence label, and a `View evidence` action. Important narrative messages can be kept alongside evidence, but visually distinguish dialogue from verified facts.

**Evidence labels:**
- `Verified fact`
- `Working hypothesis`
- `Contradicted`
- `Unresolved`
- `Action taken`

Use small parchment cards for important documents, but keep the log itself on a dark surface. Mark a new clue as `New` until opened, then remove the new badge; the clue stays accessible afterwards.

### 8.11 Screen F — Bank State

**Purpose:** Explain the team's simulated financial position before and after decisions.

**Metrics:**
- Liquid reserves.
- Capital buffer.
- Withdrawal pressure.
- Customer confidence.
- Payment capacity.
- Fraud exposure.

Each metric requires: current value, unit/scale, status label, concise definition, source or calculation note, and trend only if multiple valid historical state points exist. Do not use decorative sparklines with invented values.

A `Decision history` table lists action, time, cost, key result, and whether it was accepted. Selecting a row opens the before/after values and the backend's reason text.

### 8.12 Screen G — Results

**Availability:** display only after the organizer releases results.

**Content:**
- Final team score and rank (if ranks are released).
- Score breakdown by published categories.
- Final bank outcome.
- Evidence/decision highlights.
- Unresolved risk and customer impact summary.
- `Review investigation` action linking to the evidence log.

Do not rely solely on a giant leaderboard. A clear score breakdown makes judging transparent and lets participants understand why a result occurred. Before release, show a neutral `Results are being verified by the organizers` state.

### 8.13 Organizer Console

**Purpose:** Run the entire event reliably with minimal ambiguity.

**Top-level status:**
- Event phase and official server time.
- Current round and open/paused/closed state.
- API health and database readiness.
- Number of connected/recently active teams.
- Submissions received / pending / rejected.
- Local network / service warning if known.

**Round controls:**
- `Start round`, `Pause`, `Resume`, `End round`.
- Every consequential action shows a confirmation and clear resulting state.
- Pausing must freeze the authoritative round timer according to event rules; if pause does not freeze it, the UI must say so. Decide this rule before the event.
- Closing a round must clearly state that new submissions will be rejected.

**Team table:** team code/name, connection/last seen, current round, latest submission state, score status (not necessarily score during the event), and a detail drawer. Use neutral statuses instead of a red row for every disconnected team.

**Result release:** require explicit confirmation and show which result set will become public. Recalculating scores must be an audited action. Any reset/destructive command must be separated from ordinary controls and require confirmation.

**Permissions:** organizer controls must be protected by backend authorization; a hidden button or secret URL is not sufficient.

---

## 9. Component-level specification

### 9.1 Buttons

| Variant | Appearance | Intended use |
|---|---|---|
| Primary | Gold fill `--hl-gold`, dark text `--hl-text-inverse` | Main task action, join, submit, confirm |
| Secondary | `--hl-surface-2`, strong border, primary text | Inspect, compare, open map, cancel a dialog |
| Forest | `--hl-forest-800`, primary text, border slightly lighter | Secondary brand-level action; use sparingly |
| Ghost | Transparent, secondary text, hover overlay | Low-emphasis navigation or inline action |
| Danger | Danger border/text, dark background; never solid bright red by default | Destructive organizer action or confirmed high-risk action |
| Link | Text with clear hover/focus and underline when ambiguity is possible | Inline navigation or evidence reference |

**Dimensions:** standard height 44px, compact 36px only for dense toolbar controls, horizontal padding 14–18px, radius 7px. Button text uses 14px/600. Loading state keeps the original label available to assistive technology. Don't shrink buttons on hover; a very subtle press response is enough.

**State behavior:**
- Default: defined base style.
- Hover: lighten or add a 7% warm overlay; 120–150ms.
- Focus-visible: 2–3px `--hl-focus` ring with 2px offset.
- Pressed: 100ms visual response, optional scale down to 0.985.
- Disabled: muted background + disabled text; if it is unavailable because of a game rule, show why nearby.
- Loading: prevent duplicate submission; preserve dimensions to avoid layout shift.

### 9.2 Inputs and selects

- Minimum height 44px.
- Dark field surface `--hl-surface-2`.
- Standard border `--hl-border-strong`.
- Text `--hl-text-primary`, placeholder `--hl-text-muted`.
- Focus border `--hl-focus` plus visible ring.
- Error border `--hl-danger` and text below with an icon and explanation.
- Never use placeholder text as the only field label.
- Validation should appear after submit or after a field has been meaningfully touched, not aggressively on every keystroke.

### 9.3 Cards and panels

- Default surface `--hl-surface-1` with standard border.
- Hover elevation only when the card is a real clickable target.
- Noninteractive metric cards do not pretend to be buttons.
- Use `h3`/`h4` consistently, then value/description, then optional metadata.
- Parchment cards are a named variant with paper colors and ink text; do not mix parchment and dark-surface typography without explicit variants.

### 9.4 Status badges

- Height 24–28px, horizontal padding 8–10px, radius 999px.
- Include a short text label, optionally with a small icon.
- Success = `--hl-success` on `--hl-success-bg`.
- Warning = `--hl-warning` on `--hl-warning-bg`.
- Critical = `--hl-danger` on `--hl-danger-bg`.
- Information = `--hl-info` on `--hl-info-bg`.
- Neutral = `--hl-text-secondary` on `--hl-surface-3`.
- Use no badge for ordinary metadata such as every round number or timestamp.

### 9.5 Tabs and navigation

- Main navigation active state: dark green surface + 3px gold edge or underline + primary text.
- Inactive state: secondary text; hover uses an understated surface fill.
- Current round must have a clear label; avoid relying on a tiny glowing dot.
- Tabs use a 2px active underline and stable position; switching tabs must not shift the layout.

### 9.6 Tables

- Header background: `--hl-surface-2`; header text: `--hl-text-secondary`; body background: `--hl-surface-1`.
- Row divider: `--hl-border-subtle`.
- Alternating row fill is optional and extremely subtle; avoid zebra striping so strong that it competes with anomaly indicators.
- Hover row: `--hl-hover-overlay`.
- Selected row: `--hl-selection-bg` plus `--hl-selection-edge` left rail.
- Sort order shown with arrow + accessible label.
- Numbers align right; units are visible in the column heading or value.
- Long IDs use monospace and copy affordance where useful; copying must give feedback.
- On narrow screens, allow horizontal scroll and provide a compact columns chooser. Never hide essential information without a discoverable path.

### 9.7 Dialogs and drawers

- Modal base: `--hl-surface-1`, `--hl-border`, radius 14px, comfortable padding 24px.
- Scrim: `--hl-overlay` with 68–76% opacity.
- Standard dialog width: 480–600px; evidence drawer: 360–440px.
- Focus is trapped within a modal when open; Escape closes noncritical dialogs; focus returns to the control that opened it.
- For high-impact actions, use a confirmation summary—not a generic `Are you sure?`.
- Drawers should not cover the main Submit button or the timer. On smaller layouts, use a full-height drawer route or modal panel.

### 9.8 Tooltips and help

Tooltips explain a metric or icon, not essential mission instructions. Support keyboard focus; do not make information mouse-hover-only. A tooltip should open after around 300ms hover/focus and disappear after the pointer leaves, with enough delay to move into the tooltip if it contains links.

### 9.9 Toasts, inline errors, and system notices

- Toasts are appropriate for short confirmations such as `Copied reference` or `Draft saved`.
- Validation errors and unresolved submission errors stay inline until corrected/dismissed.
- Connection loss appears in a persistent status strip, not only as a toast that vanishes.
- Avoid repeated duplicate toasts during polling or reconnection.
- Every system message explains what happened and what the user can do next.

### 9.10 Icons

- Use one consistent line icon family, preferably Lucide React or the approved in-repo equivalent.
- Default icon size: 18px; dense table icon: 16px; major empty-state icon: 28–32px.
- Standard stroke around 1.75–2px, with consistent alignment.
- Avoid mixing emoji, filled illustrations, thin line icons, and 3D icon packs in one view.
- Icon-only buttons require accessible names and a tooltip/focus label.

---

## 10. Motion and animation system

Motion should be deliberate and event-driven. It should guide attention, explain a state change, and make a discovery memorable without adding friction to analysis.

### 10.1 Timing and easing tokens

| Token | Duration | Easing | Use |
|---|---:|---|---|
| `motion-instant` | 80ms | `ease-out` | Press feedback, tiny icon response |
| `motion-fast` | 130ms | `cubic-bezier(0.2, 0, 0, 1)` | Hover, focus-adjacent color change |
| `motion-ui` | 180ms | `cubic-bezier(0.2, 0, 0, 1)` | Tabs, simple panel changes, dropdowns |
| `motion-panel` | 240ms | `cubic-bezier(0.22, 1, 0.36, 1)` | Drawer/modal entrance |
| `motion-content` | 300ms | `cubic-bezier(0.22, 1, 0.36, 1)` | Short story card/round title reveal |
| `motion-chart` | 450ms | `cubic-bezier(0.2, 0.8, 0.2, 1)` | Gauge and value interpolation after confirmed state |
| `motion-route` | 700ms | `ease-in-out` | Confirmed map route draw |
| `motion-clue` | 650ms | `cubic-bezier(0.22, 1, 0.36, 1)` | New clue/node reveal |
| `motion-finale` | 1200ms maximum | custom, slow ease | Ninth Bell final reveal only |

No everyday control should animate for longer than 300ms. The route and clue timings are allowed because they explain a meaningful discovery. Never block interaction while a decorative animation is playing.

### 10.2 Animation catalog

| Trigger | Animation | Duration | Rules |
|---|---|---:|---|
| First opening render | Low-opacity stone texture fade + ledger title reveal | 900–1400ms | Static fallback; no flashing |
| Ledger entry appears | Opacity + short vertical settle | 180–260ms per small group | Do not animate hundreds of table rows one by one |
| Primary button press | Slight darken / scale to 0.985 | 80–100ms | Must remain usable at 60Hz and low-power laptops |
| Tab change | Underline slides or cross-fades | 160–180ms | Do not slide the whole page horizontally |
| Drawer opens | Fade + short 8px shift | 200–240ms | In reduced-motion mode, fade only |
| Chart/bank metric updates | Interpolate previous value to confirmed value | 350–450ms | Never animate a predicted value as if it were confirmed |
| New clue returned | Node appears, edge draws, compact clue card fades in | 600–700ms | Only for a new server event; then it becomes static |
| Route discovered | SVG path draw with soft gold accent | 600–800ms | No continuous pulsing after the route is revealed |
| Suspicious cluster selected | Neighbor edges brighten; others dim slightly | 180–260ms | Never make the rest of the graph unreadable |
| Submission accepted | Check icon + `Accepted` label | 160–220ms | No confetti; show result text |
| Submission rejected | Static error state + brief border emphasis | 150ms | No shake animation for routine errors |
| Round starts | Round title overlay then mission context | 250–350ms | Skip/continue policy controlled by event config |
| Ninth Bell sequence | Bell mark illuminates once per approved beat, then final result | Up to 1200ms | Not repeated on refresh; video can be skipped if permitted |
| Reconnect | Small connection label transition | 120–180ms | Never replay previous clues or all historic animations |

### 10.3 Motion that is prohibited

- Continuous flashing, strobing, rapid brightness changes, or high-frequency shaking.
- Constant animated particles behind text or data.
- Parallax movement of large backgrounds while users scroll through data.
- Replaying all clue reveals when a page refreshes.
- Long unskippable animations between round entry and task access.
- Animation that implies a financial result before the backend confirms it.
- Sound that auto-plays repeatedly or carries the only explanation of a clue.

### 10.4 Reduced-motion and performance

Respect the operating system's reduced-motion preference. With reduced motion enabled:
- Replace transform/route movement with short fades or a static final state.
- Disable decorative parallax and automatic particle motion.
- Do not autoplay ambient background video.
- Keep essential information visible immediately; no typewriter-only text.
- Allow the participant to continue as soon as the backend state is ready.

Use the framework's reduced-motion support rather than rolling a separate inconsistent custom behavior. See [Motion for React accessibility guidance](https://motion.dev/docs/react-accessibility).

### 10.5 Audio and cinematic fallback

- Sound is optional and muted by default until the user explicitly enables it.
- Dialogue requires captions/subtitles.
- Keep all story-critical text as real UI text, not only embedded in a video.
- Provide local MP4/WebM, a poster image, and a text/static fallback.
- Test playback without internet and on the event's actual laptop hardware.
- Do not use franchise movie footage, logo art, character likenesses, or music unless the event has appropriate permissions. If permission is unavailable, create an original wizarding-bank world and original character designs.

---

## 11. Timer, Ninth Bell, and urgency behavior

The event clock is a backend-owned value. The browser can render a countdown using the last synchronized server timestamp, but it must reconcile with backend time after refresh, reconnect, pause, or resume.

### Timer style

- Timer digits use the data monospace font and tabular numerals.
- Standard state: primary text with a muted gold bell/clock icon.
- 5 minutes or less: amber label `Time running short`.
- 1 minute or less: static critical styling with text `Final minute`.
- Paused: show `Paused by organizer`; do not continue counting visually.
- Round closed: stop the countdown and show `Round closed`.

Do not pulse or flash the timer every second. Update the digits once per second without width shifts. Screen readers should not announce every tick; announce meaningful thresholds and pause/closure changes.

### Story relationship

The Ninth Bell progress mark should be visible from the opening onward, but the game must not rely on one animated countdown to explain the deadline. Pair it with text: `Settlement deadline`. The final mark changes state only according to the official event state.

### Timer decisions to lock before production

- Whether organizer pause freezes all team deadlines.
- Whether a cinematic's duration is inside or outside each round's official time.
- What happens to draft answers after a round closes.
- Whether a team reconnecting late can enter the current task without replaying scenes.

Recommended default: cinematic and briefing fit inside the official event schedule; organizer pause freezes the active round clock; drafts remain drafts and are not silently submitted; reconnect routes to the current authoritative state.

---

## 12. Loading, empty, error, and recovery states

### 12.1 Loading

- Use a compact spinner beside the action label for short API calls.
- Use skeletons only for a genuinely expected content region; keep their brightness close to the surrounding surfaces.
- If loading takes longer than 3 seconds, show a useful status sentence.
- Never show fake financial data to make a page look alive.
- If video is loading, expose the static poster and text summary without waiting forever.

### 12.2 Empty states

Every empty state explains why it is empty and what can be done next.

Examples:
- No filters matched: `No records match these filters.` → `Clear filters`.
- No clue found yet: `No clues have been confirmed in this round.` → `Continue investigation`.
- No decisions made: `No financial actions have been applied yet.` → `Review available actions`.
- No results released: `Results are being verified by the organizers.`
- No network data available: `This dataset does not contain relationship links.`

Use one modest icon if useful; don't fill empty space with random magical ornaments.

### 12.3 Error categories

| Error | Visual treatment | User action |
|---|---|---|
| Invalid team code | Inline field error | Check code and retry |
| API unreachable | Persistent connection banner | Retry / verify local Wi-Fi / ask organizer |
| Database temporarily unavailable | Clear error state, no fake success | Retry status check; notify organizer if persistent |
| Submission rejected because round closed | Locked submit panel with deadline reason | Review saved draft; contact organizer only if instructed |
| Action is unaffordable | Inline resource/cost mismatch | Adjust selected action |
| Partial credit | Neutral/warning outcome panel with scored and missing parts | Review evidence, continue if rules allow |
| Duplicate retry | Return already-recorded status | No duplicate state change |
| Asset/video failed | Poster + text alternative | Continue in text/static mode |

### 12.4 Reconnection

On connection loss:
1. Keep the current readable screen visible.
2. Show a persistent `Connection lost — attempting to reconnect` status.
3. Disable only actions that cannot safely proceed offline; do not pretend they succeeded.
4. When reconnected, request authoritative game state.
5. Restore accepted submissions, clues, scores, round timer, and financial state.
6. Do not replay historical animation events; show a static `State restored` notice if helpful.

Do not queue financial actions locally unless a formally designed server-safe retry/idempotency scheme exists. A delayed action after a deadline could change game state unfairly.

---

## 13. Data visualization and financial UX rules

### 13.1 General analytics rules

- Every chart must answer a mission question or support a specific decision.
- Use visible titles, units, time ranges, axis labels, and legends where needed.
- Prefer a simple bar, line, or scatter chart over decorative 3D charts.
- Do not use pie charts with many categories.
- Tooltips should show the exact underlying values and field labels.
- Explain uncertainty with words such as `Estimated`, `Possible`, or `Confirmed`.
- Tables and graphs must show equivalent evidence where necessary; no task may require interpreting only a complex graph.
- Chart animations should be short and disabled/reduced under the user's reduced-motion preference.

### 13.2 Financial metric behavior

Metrics must be semantically distinct:

- **Liquidity / liquid reserves:** resources immediately available for withdrawals and payments in the fictional bank model.
- **Capital:** loss-absorbing financial buffer in the model; never label it as available cash.
- **Withdrawal pressure:** predicted or simulated demand on liquid reserves; indicate whether it is a scenario input or calculated value.
- **Customer confidence:** clearly define whether this is a 0–100 index, percentage, or game score.
- **Payment capacity:** available simulated ability to process required payments, with units or scale defined.
- **Fraud exposure:** estimated or confirmed amount at risk, not the same as realized loss.

Tooltips can carry the detail, but the first screen must still make the metric name and units clear. Any percentage must have a defined denominator.

### 13.3 Before/after comparisons

After a team action, show:
- Previous value.
- New value.
- Absolute change and/or percentage change where meaningful.
- Status label.
- One plain-language consequence returned by the backend.

Use side-by-side values on desktop and stacked values on narrow screens. Color the change according to its *meaning*, not automatically green for an increase or red for a decrease. For example, increased fraud exposure is bad while increased liquidity may be good.

---

## 14. Story, evidence, and franchise presentation

### 14.1 Character cards

Character information should be short and functional. A character's role is to explain a bank rule, challenge unsupported assumptions, or provide a clue that can be checked against evidence. Characters must not solve the analysis for participants.

A dialogue card includes:
- Speaker name / role.
- Dialogue text.
- Optional locally stored portrait or original emblem.
- Caption text when an audio scene is used.
- `Continue` or `Return to evidence` action if the dialogue interrupts the task.

Do not use a character portrait as the only means of identifying a speaker. Do not create new dialogue that asserts a canonical culprit unless approved in the story bible.

### 14.2 Evidence vs. hypothesis

The visual language must distinguish:
- **Source record:** a raw row or documented input.
- **Verified fact:** supported by accepted evidence.
- **Hypothesis:** a team's proposed interpretation.
- **Contradiction:** evidence that conflicts with a claim.
- **Action:** a financial or investigative intervention already applied.

Use label + icon + text, not color alone. A red border is not a substitute for a reason.

### 14.3 Licensing-safe asset direction

The current story uses recognizable Wizarding World elements. Before a public or sponsored event, confirm permission for the intended uses of protected names, characters, logos, film clips, music, portraits, and other assets. This document does not establish that permission. If permissions are not available, retain the gameplay structure but use a fully original wizarding bank, original characters, original symbols, and original cinematic/audio assets. Avoid subtly tracing movie screenshots and treating that as original art.

---

## 15. Technical boundaries that affect UI

### 15.1 Frontend vs. backend

| Concern | Frontend (Next.js + React) | Backend (FastAPI) |
|---|---|---|
| Render screens, tables, graphs, dialogs | Yes | No |
| Play approved animations for a confirmed event | Yes | Returns event/state identifiers |
| Validate basic field format for helpful UX | Yes, as convenience | Must validate again authoritatively |
| Validate team code/session | Display response | Yes |
| Decide whether finding is correct | No | Yes |
| Calculate authoritative score | No | Yes |
| Apply financial action and enforce resource budget | No | Yes |
| Decide clue/route unlocks | No | Yes |
| Enforce official deadline | Display synchronized clock | Yes |
| Save accepted submissions and current game state | Send request/show result | Yes, through PostgreSQL |
| Protect answer keys and hidden ground truth | Never store in participant bundle | Yes, server-side only |
| Organize start/pause/end round commands | Admin controls and feedback | Authorize and execute |

Next.js is a React framework; the intended frontend is **Next.js using React components**, not two separate frontend stacks. See the [official Next.js documentation](https://nextjs.org/docs).

### 15.2 Event and animation contract

Use stable event IDs/types returned by the backend. The frontend maps the approved event type to a known message and animation preset. The backend should not send arbitrary script or animation code.

Example event types:

- `ROUND_STARTED`
- `SUBMISSION_ACCEPTED`
- `SUBMISSION_REVIEWED`
- `FINDING_CONFIRMED`
- `CLUE_UNLOCKED`
- `ACTION_APPLIED`
- `ROUTE_DISCOVERED`
- `ROUND_PAUSED`
- `ROUND_CLOSED`
- `FINAL_SETTLEMENT_COMPLETE`
- `RESULTS_RELEASED`

Each event must be safe to receive twice. If the frontend already handled an event ID, it must not double-add a clue, double-increment a score, or replay the historical reveal. On refresh, restore state first and animate only genuinely new events.

### 15.3 Recommended UI implementation tools

| Concern | Recommendation | Boundary |
|---|---|---|
| Application and routing | Next.js + React (App Router for a new build) | React components live inside the Next.js application; do not create a second standalone frontend. |
| Styling | Tailwind CSS plus `tokens.css` CSS variables | Palette and reusable states come from design tokens; do not scatter one-off hex codes through utility classes. |
| Component/page motion | Motion for React, with CSS transitions for simple hover/focus effects | Use it for clear state transitions and approved clue/route reveals; respect reduced motion. |
| Underground map and relationship graph | React + SVG | SVG keeps nodes/edges individually selectable and works well for a 2D evidence map. Provide a table/list equivalent. |
| Conventional charts | Recharts or another small, tested React chart library | Use only chart types needed by the rounds; no decorative 3D charts. |
| Cinematics | Native HTML video for local MP4/WebM assets | Essential copy, captions, controls, timer, and status remain real UI. Include a poster and static fallback. |
| Icons | One consistent local icon library, e.g. Lucide React | Avoid mixing unrelated icon packs. |
| Live updates | Start with HTTP requests and tested polling; add WebSockets only if event behavior requires them | Reconnect by fetching authoritative state. Do not add real-time infrastructure just for visual effect. |

Do not add PixiJS, Three.js, a 3D game engine, or multiple overlapping animation libraries for the MVP. Introduce a heavier rendering tool only when one specific approved scene cannot reasonably be implemented with CSS/SVG/video and the event laptop has passed performance tests.

### 15.3 Offline-first asset requirements

- Store video, poster images, textures, icons, approved fonts, and data dictionary files locally.
- No external CDN, external image search, cloud font request, analytics beacon, or external AI API is required for gameplay.
- Prefer SVG/CSS for small decorative effects and map shapes.
- Keep opening video encodings tested at the event's actual screen resolution and network conditions.
- The application should continue to provide the task text and key controls if video/audio fails.

---

## 16. Story / event flow rule

The story remains one continuous investigation, but every team's game state is isolated by default in `plan_v2.md`. This is fair for competition scoring, but it should not look as if one team's action changed another team's bank.

**Recommended presentation:** label financial metrics as `Your team simulation` or `Team scenario state`, while keeping the public story beats consistent across teams. Do not expose other teams' current bank metrics or strategy. The organizer may see operations/status separately.

Recommended round progression:

1. Team joins and reaches a readiness state.
2. Organizer begins the synchronized opening.
3. Round 1 exposes ledger evidence.
4. Round 2 turns the ledger discrepancy into a liquidity/customer-protection trade-off.
5. Round 3 exposes the identity/transaction network without declaring every connected account fraudulent.
6. Round 4 combines prior evidence and identifies Vault Zero's function.
7. Round 5 asks for a constrained intervention before final settlement.
8. Results show the bank outcome derived from the actual saved decisions.

The exact perpetrator, fraud mechanism, canonical clue chain, and final reveal are not fully specified in the current plan. Do not invent those facts in the UI. Finalize them in `docs/story-bible.md` first.

---

## 17. Accessibility and keyboard behavior

Target WCAG 2.2 AA. Accessibility is part of the game mechanics: participants must be able to analyse and submit evidence even when sound is off, motion is reduced, or a mouse is unavailable.

### Required behaviors

- All actions accessible through keyboard navigation in a logical order.
- Clear, visible focus ring using `--hl-focus`.
- Focus must not be fully obscured by sticky bars, dialogs, or drawers.
- Form fields have persistent labels and useful error messages.
- A status is expressed with text/icon as well as color.
- Captions/subtitles for dialogue; all critical story facts are readable on screen.
- Charts have a text summary or accessible data alternative.
- Network graph has equivalent table/list information.
- Reduced-motion preference is respected.
- No flashing/strobing interaction effects.
- Text remains usable at 200% browser zoom without loss of essential content.
- Click/tap targets should be at least 44×44px where practical.
- Modal open/close returns focus predictably.
- Timer updates are not announced every second by screen readers; announce thresholds and state changes instead.

Reference: [W3C WCAG 2.2](https://www.w3.org/TR/wcag/) and [W3C guidance on WCAG 2.2 changes](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/).

---

## 18. Suggested frontend component organization

Component and route names may differ, but keep responsibilities modular and shared:

```text
frontend/
  app/
    join/page.tsx
    opening/page.tsx
    game/page.tsx
    game/investigation/page.tsx
    game/map/page.tsx
    game/evidence/page.tsx
    game/bank/page.tsx
    results/page.tsx
    organizer/page.tsx

  components/
    shell/
      AppShell.tsx
      TopBar.tsx
      NavigationRail.tsx
      RoundStatusStrip.tsx
      ConnectionStatus.tsx

    story/
      OpeningScene.tsx
      DialogueCard.tsx
      RoundEntryScene.tsx
      ClueReveal.tsx
      NinthBellSequence.tsx

    mission-control/
      MissionSummary.tsx
      MapPreview.tsx
      BankMetricsSummary.tsx
      RecentEvents.tsx

    investigation/
      DatasetToolbar.tsx
      DataTable.tsx
      RecordDetailsDrawer.tsx
      ChartPanel.tsx
      RelationshipGraph.tsx
      EvidenceSelection.tsx
      SubmissionForm.tsx

    bank/
      BankMetricCard.tsx
      FinancialDecisionCard.tsx
      ActionConfirmation.tsx
      BeforeAfterComparison.tsx
      DecisionHistory.tsx

    map/
      UndergroundMap.tsx
      MapNode.tsx
      MapEdge.tsx
      MapLegend.tsx
      EvidenceDrawer.tsx

    evidence/
      EvidenceLog.tsx
      EvidenceCard.tsx
      EvidenceStatusLabel.tsx

    organizer/
      EventHealthPanel.tsx
      RoundControls.tsx
      TeamStatusTable.tsx
      SubmissionMonitor.tsx
      ResultsReleaseDialog.tsx

    ui/
      Button.tsx
      Input.tsx
      Select.tsx
      Tabs.tsx
      Card.tsx
      Badge.tsx
      Dialog.tsx
      Drawer.tsx
      Tooltip.tsx
      Toast.tsx
      EmptyState.tsx
      ErrorState.tsx

  styles/
    tokens.css
    globals.css
    motion.css
```

Create tokens and reusable components first. Do not copy-paste the same button/card design into five separate round pages.

---

## 19. CSS token starter

This starter defines the shared base tokens. Extend it only when a real component need appears; do not create arbitrary hex colors inside component files.

```css
:root {
  color-scheme: dark;

  --hl-void: #090C0A;
  --hl-bg: #0D110E;
  --hl-bg-raised: #111712;
  --hl-surface-1: #141A15;
  --hl-surface-2: #1B231D;
  --hl-surface-3: #242E26;
  --hl-surface-green: #18261D;

  --hl-border-subtle: #303A31;
  --hl-border: #465346;
  --hl-border-strong: #667563;

  --hl-text-primary: #F1EBDD;
  --hl-text-secondary: #C2C5B8;
  --hl-text-muted: #98A092;
  --hl-text-disabled: #848B81;
  --hl-text-inverse: #171B16;

  --hl-forest-950: #102319;
  --hl-forest-900: #173426;
  --hl-forest-800: #244A36;
  --hl-forest-700: #305B42;
  --hl-fern: #7CA98A;
  --hl-gold: #D8B974;
  --hl-gold-deep: #C8A45D;
  --hl-gold-pale: #F2D28A;
  --hl-bronze: #8A7045;

  --hl-paper: #EDE2CB;
  --hl-paper-light: #F7F0E2;
  --hl-paper-aged: #D8C8A9;
  --hl-paper-shadow: #B8A786;
  --hl-ink: #292A23;
  --hl-ink-secondary: #45463C;
  --hl-ink-muted: #59584E;

  --hl-success: #A3D2AE;
  --hl-success-bg: #1A2B20;
  --hl-warning: #F1C27B;
  --hl-warning-bg: #302719;
  --hl-danger: #F0A096;
  --hl-danger-bg: #35211F;
  --hl-info: #B0D2E1;
  --hl-info-bg: #1C2A31;

  --hl-focus: #F2D28A;
  --hl-selection-bg: #2B3A2D;
  --hl-selection-edge: #D8B974;
  --hl-hover-overlay: rgba(216, 185, 116, 0.07);
  --hl-pressed-overlay: rgba(216, 185, 116, 0.12);
  --hl-disabled-bg: #20251F;
  --hl-overlay: rgba(5, 7, 5, 0.72);

  --hl-space-1: 4px;
  --hl-space-2: 8px;
  --hl-space-3: 12px;
  --hl-space-4: 16px;
  --hl-space-5: 20px;
  --hl-space-6: 24px;
  --hl-space-8: 32px;
  --hl-space-10: 40px;
  --hl-space-12: 48px;
  --hl-space-16: 64px;

  --hl-radius-sm: 4px;
  --hl-radius-control: 7px;
  --hl-radius-card: 10px;
  --hl-radius-modal: 14px;

  --hl-motion-fast: 130ms;
  --hl-motion-ui: 180ms;
  --hl-motion-panel: 240ms;
  --hl-motion-content: 300ms;
  --hl-motion-chart: 450ms;
  --hl-motion-route: 700ms;

  --hl-ease-ui: cubic-bezier(0.2, 0, 0, 1);
  --hl-ease-enter: cubic-bezier(0.22, 1, 0.36, 1);
}

:focus-visible {
  outline: 2px solid var(--hl-focus);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

Do not treat this CSS as the complete implementation. Components still need clear semantics, focus management, loading/disabled/error states, and appropriate contrast in their rendered combinations.

---

## 20. Design QA checklist

### Brand and visual consistency
- [ ] Core palette uses the named tokens, not random colors.
- [ ] Gold is reserved for primary action, focus-worthy discovery, and high-value emphasis.
- [ ] Parchment is limited to evidence/document variants.
- [ ] Body/data fonts are modern and readable; fantasy display fonts are used sparingly.
- [ ] Cards, buttons, inputs, tabs, badges, borders, and icons share the same shape language.
- [ ] No generic neon purple/cyan or excessive glassmorphism has entered the interface.

### Screens and gameplay
- [ ] Join screen explains invalid code and server/network errors.
- [ ] Opening works with video disabled and sound off.
- [ ] Mission Control prioritizes the current objective, map access, evidence, and essential bank indicators.
- [ ] Investigation screens have a readable table, field definitions, and structured submission.
- [ ] Graphs have a table/list equivalent and a visible legend.
- [ ] Round 2 clearly separates liquidity from capital.
- [ ] Round 5 shows an impact review before final submission.
- [ ] Results remain hidden until organizer release.
- [ ] Organizer controls clearly communicate the current round state.

### Motion and state integrity
- [ ] Success animations happen only after backend confirmation.
- [ ] Financial values animate from previous to confirmed values only.
- [ ] New clue animation is triggered by a new event ID and does not replay on refresh.
- [ ] All key flows work in reduced-motion mode.
- [ ] No task is blocked by a long cinematic.
- [ ] Loading and errors do not masquerade as success.

### Accessibility
- [ ] Color is not the sole way to express status.
- [ ] Required text meets WCAG 2.2 AA contrast targets in actual rendered states.
- [ ] Keyboard navigation follows a logical order and focus is clearly visible.
- [ ] Forms have labels and actionable errors.
- [ ] Charts/graphs expose equivalent text/data views.
- [ ] Captions and readable text cover essential story information.
- [ ] 200% zoom does not remove essential content or actions.

### Offline/event reliability
- [ ] Fonts, icons, images, video, and other essential assets load locally.
- [ ] No gameplay step requires cloud AI, remote fonts, or internet access.
- [ ] Timer reflects server state after pause/resume/reconnect.
- [ ] Refresh restores current state without replaying historical scenes.
- [ ] Team A cannot inspect Team B's private state.
- [ ] Submit/retry behavior is safe against duplicate actions.
- [ ] UI has been tested at 1280×720 and 1366×768.
- [ ] Low-powered event laptops remain responsive with the map and charts open.

---

## 21. Decisions required before final production

The following are not fully fixed by the current plan. Finalize them before creating final cinematic assets or implementing edge-case UI:

1. **Canonical fraud mechanism:** which record fields or transaction steps were manipulated, who benefits, and how the clues prove it.
2. **Definition of Vault Zero:** physical vault, restricted ledger/archive, concealed settlement endpoint, or a deliberately defined combination. Keep the explanation consistent throughout the map and finale.
3. **Canonical antagonist:** whether a named franchise character is actually involved. Do not introduce one just to surprise participants.
4. **Team isolation rule:** confirm that each team receives an isolated simulation instance while the shared story beats stay consistent. The recommended UI copy is `Your team simulation`.
5. **Opening synchronization:** teams should join/check in before the organizer starts the common opening scene; confirm when the official clock begins.
6. **Pause/deadline behavior:** whether organizer pause freezes clocks, what happens to drafts, and whether a closed round can be reopened.
7. **Exact round datasets and outputs:** fields, permitted filters, allowed submissions, data dictionary, and hidden answer keys.
8. **Scoring and tie-breaks:** weights, partial credit, false-positive penalty, action-cost rules, and tie-break order.
9. **Deployment decision:** local PostgreSQL for the internet-independent event unless a self-hosted Supabase setup passes a full offline rehearsal.
10. **Licensing and visual assets:** determine whether recognizable Wizarding World characters, names, logos, footage, and music can be used, or use original equivalents.

---

## 22. Reference links

These references support the technical and accessibility conventions used in this document. The product-specific color palette, story staging, screen layouts, and timings above are design recommendations for this project.

- [Next.js official documentation](https://nextjs.org/docs) — Next.js is a React framework; React components are used inside the Next.js application.
- [W3C WCAG 2.2](https://www.w3.org/TR/wcag/) — contrast, keyboard operation, focus, readable content, and other accessibility criteria.
- [W3C: What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/) — focus visibility and additional WCAG 2.2 guidance.
- [Motion for React accessibility](https://motion.dev/docs/react-accessibility) — reduced-motion behavior, disabling autoplay, and replacing large movement with fades.
- [FastAPI official docs](https://fastapi.tiangolo.com/tutorial/first-steps/) — API route fundamentals and OpenAPI-based interface documentation.
- [PostgreSQL transaction documentation](https://www.postgresql.org/docs/current/transactions.html) — transaction processing background relevant to saving a submission and its associated game-state updates consistently.

---

## Final design principle

**Make the player feel like an investigator, not a spectator.** The world provides atmosphere; the evidence provides truth; the backend determines consequences; and the interface makes those consequences easy to understand. The best screen is not the one with the most effects—it is the one where a team can make a difficult, evidence-based decision quickly and confidently.
