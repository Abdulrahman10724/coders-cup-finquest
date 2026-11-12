# Round 3 Frontend — Current UI Handoff

This document describes the **existing participant-facing Round 3 frontend** so another designer or AI can understand the current baseline before proposing visual improvements. Scope is Round 3 only. The application is a dark, cinematic Gringotts emergency-treasury simulation called **“A Run on Gringotts”** / **“Round III: Liquidity Crisis.”**

## Where the UI comes from

- Route family: `/round-3` and nested paths such as `/round-3/dashboard`, `/round-3/borrowers`, `/round-3/assets`, `/round-3/outflows`, `/round-3/review`, and `/round-3/verdict`.
- The route page files are placeholders. The participant `round-3/layout.tsx` mounts `LivingVaultGame`, and that client component selects the visible screen from the URL. The normal authenticated participant shell still surrounds the route.
- Main UI/state orchestration: `Finquest_Frontend/frontend/src/features/round-three/living-vault-game.tsx`.
- Borrower inbox and negotiation: `.../features/round-three/borrower-messaging.tsx`.
- Asset catalogue, investigation documents, and liquidation confirmation: `.../features/round-three/asset-catalog.tsx`.
- Round 3 styling is in `Finquest_Frontend/frontend/src/styles/round-three.css`, imported globally by `src/app/globals.css`. Shared colors and fonts are defined in `src/styles/tokens.css`.
- `siege-intro.tsx` and `stations.tsx` contain an alternate cinematic intro and station-panel UI, but the current `LivingVaultGame` does not render them. Treat them as existing dormant modules, not as the current screen design.

## Visual language

The overall treatment is a **dark fantasy banking operations console**: near-black/navy rooms, aged gold instrumentation, parchment legal documents, vault imagery, restrained green success, and emergency red. Most surfaces are square-cornered or only subtly rounded, separated by thin gold-tinted rules. Gold outlines and glows indicate interactive or selected elements. Typography combines cinematic serif headings with compact uppercase labels and monospaced financial figures.

| Role | Current color | Use |
| --- | --- | --- |
| Main background | `#090C10` | Dark blue-black application canvas |
| Workspace background | `#0D1117` | Large work areas and strips |
| Cards/surfaces | `#0E131A`, `#11161D` | Panels and cards |
| Gold | `#C9A24A` | Borders, icons, calls to action, highlights |
| Light gold | `#EBCF86` | Main metric emphasis and selected states |
| Primary text | `#F0EDE6` | High contrast text |
| Parchment text | `#EADFC4` | Warm headings/body on dark panels |
| Muted text | `#A99F88`, `#7B8794` | Secondary information and captions |
| Danger | `#D64545` / `#FFB4AE` | Crisis, shortfall, warning values |
| Success | `#55C57A` / `#8EE8AA` | Restored liquidity, valid preview, completion |

Fonts are loaded in `globals.css`: **Cinzel** for display headings, **Spectral** for body copy, **Marcellus SC** for small labels, and **JetBrains Mono** for numeric/ledger data. Current UI uses Lucide line icons. Buttons are mostly uppercase and letter-spaced; primary buttons use a gold gradient with dark text, secondary controls use dark transparent fills and gold borders.

### Motifs and motion

- Vault doors, brass/gold hardware, banking records, seals, stamps, ledger rules, and dark cinematic lighting establish the setting.
- Crisis alert uses a large vault silhouette and layered red siren lighting with pulsing/flickering effects behind the message.
- The dashboard liquidity indicator is drawn as an industrial horizontal pipe with animated flowing fill and a statutory target marker.
- Asset investigation opens a formal banking document with confidentiality/auction stamps, clues, and findings; liquidation has its own parchment confirmation sheet.
- Motion is used for alert lights, card hover lift, small transitions, and simulated correspondence typing. CSS has a reduced-motion override for some effects.

## Current screens and flow

### 1. Emergency alert — `/round-3`

Full-screen dark crisis opening. A glowing, oversized circular vault door sits behind the centered content. Red emergency light washes and beams surround it. A red outlined badge says **“IMMEDIATE EMERGENCY DECLARATION”**, followed by the large gold/white heading **“A RUN ON GRINGOTTS.”** A parchment notice labeled **“EMERGENCY TREASURY DIRECTIVE”** explains depositor panic and the liquidity shortfall. It presents opening cash (1,280 G), current available cash (animated down toward the current state), and the 1,000 G statutory minimum. A prominent gold **“ENTER EMERGENCY TREASURY”** button leads to the dashboard. The persistent top bar shows the round title and Dashboard link; this opening has no turn label until state-driven screens.

### 2. Treasury dashboard — `/round-3/dashboard`

The page starts with a mission badge and large heading **“WELCOME TO GRINGOTTS EMERGENCY TREASURY”** with a short mission paragraph. A broad liquidity gauge shows **Current Balance**, **Required Liquidity**, and **Surplus/Shortfall**, then a horizontal metallic pipe fill against the 1,000 G marker. Values use gold, green, or red to communicate state.

Below, **“TREASURY INTERVENTION TRACKS”** introduces three large image-backed cards in a desktop row (single column on narrow screens):

1. **Borrower Recovery** — records image, availability badge, maximum three agreements, agreements completed, liquidity recovered, and Enter/View Covenants action. Lock decisions appears after staging actions.
2. **Asset Liquidation** — vault image, maximum three sales, sale count and proceeds, and Enter/View Auctions action. Lock decisions appears after staging actions.
3. **Final Treasury Submission** — ledger image, sealed/locked visual until borrower and asset tracks are locked, then an available state.

A full audit ledger link opens a history overlay. After actions have been staged, a floating **Action Plan** drawer appears: ordered action list, remove/clear controls, Preview Delta, liquidity preview, and Commit Plan. It is hidden on the alert and final review screens. The top bar shows the current location, **Turn N of 3**, and a Dashboard link.

### 3. Borrower recovery — `/round-3/borrowers`

This is a correspondence/inbox experience rather than a generic form. The inbox is headed **“DEBTOR CORRESPONDENCE TERMINAL”** with a return-to-dashboard control and legend/status indicators. It lists six borrower conversations, with unread/sealed status and a preview. Selecting a borrower opens a focused chat layout with a conversation thread styled like formal correspondence/parchment and a negotiation instrument area. Messages have sender identity and timestamps; an animated quill/typing state can appear. The player configures an early repayment offer using presets and financial controls, sends it, sees the borrower response, and can stage accepted recovery. A locked track becomes read-only.

On mobile, the inbox and chat adapt to a compact single-column/full-height conversation; several secondary header details are hidden to save width.

### 4. Asset liquidation — `/round-3/assets`

The catalogue header identifies **“CHAMBER OF LAST RESORTS · ASSET CATALOGUE”**, with return control and metrics for investigation credits (five initially) and sale quota. The catalogue presents image-led asset tiles with category, book value, estimated sale proceeds, investigated status, and sold status. An **INVESTIGATE** action opens an **ASSET INVESTIGATION RECORD** document for the selected asset: Gringotts masthead, asset image/name, book/sale values and discount, ownership/market/financial clues, and findings/recommendation. Investigation credits are consumed once per asset; revealed findings remain available on return. Proceeding to liquidation opens a separate **CONFIRM ASSET LIQUIDATION** sheet; confirmation stages a sale rather than silently committing it. A locked track is read-only.

### 5. Outflow management — `/round-3/outflows`

An introductory briefing at `/round-3/outflows/briefing` explains expenditure control and the Depositor Panic Hall, then continues to the workspace. The workspace is titled **“DEPOSITOR PANIC HALL & OUTFLOW CONTROL.”** It combines an eligible expenditure deferral ledger/table with a **Goblin High Council Discount Window** facility card. Rows show obligations and their financial consequences; controls let the player defer eligible outflows or draw the facility. Decisions are added to the staging plan and can be reviewed before commit.

### 6. Final treasury review — `/round-3/review`

An **“OFFICIAL GRINGOTTS EMERGENCY STATEMENT”** is presented as a parchment audit document with an **AUDIT READY** stamp. It summarizes financial metrics and separates decisions into borrower recovery settlements, asset liquidation proceeds, and outflow controls/facility draws. A final submission action opens a confirmation dialog. The action-plan drawer is suppressed here; return control goes back to dashboard.

### 7. Verdict — `/round-3/verdict`

A centered verdict card with a Gringotts wax seal presents either **“LIQUIDITY RESTORED”** in success treatment or **“LIQUIDITY SHORTFALL”** in danger treatment, plus narrative outcome, final liquidity, requirement, final revision, and total action count. Actions are **Review Simulation** and **Return to Dashboard**.

## Shared layout and interaction notes

- The top navigation is a persistent dark bar with left-aligned **ROUND III: LIQUIDITY CRISIS**, a centered current-location breadcrumb on most screens, and right-aligned turn timer and Dashboard link.
- Participant content is stateful and URL-addressable; moving between nested Round 3 routes keeps the game component mounted so local negotiations and decisions survive navigation.
- Financial decisions are staged first. Preview validates and displays a delta; Commit Plan persists the plan. The final review then submits the treasury outcome.
- Common panel vocabulary: thin gold divider/border, dark inset background, serif title, small uppercase label, monospaced amount, status badge, and one gold primary action.
- Layout widths are generally capped around 1,080–1,400 px for workspaces; dashboard cards are responsive, and the borrower experience has explicit mobile rules. The alert and verdict are designed as cinematic centered compositions.

## Guidance for an AI asked to enhance this frontend

Treat this as the current visual baseline, not a blank slate. Keep the Round 3 identity (Gringotts, emergency liquidity, dark financial-console palette, parchment legal artifacts, financial-state clarity) recognizable. Improve hierarchy, spacing, accessibility, responsive behavior, and consistency across the dashboard, correspondence, catalogue, outflows, review, and verdict. Preserve the meaning and order of financial figures, staged-versus-committed distinction, locked states, and confirmation steps unless specifically asked to change product behavior. The unused `SiegeIntro` / `StationPanel` modules are not evidence of what is currently on screen.

## Source files to inspect

- `Finquest_Frontend/frontend/src/features/round-three/living-vault-game.tsx`
- `Finquest_Frontend/frontend/src/features/round-three/borrower-messaging.tsx`
- `Finquest_Frontend/frontend/src/features/round-three/asset-catalog.tsx`
- `Finquest_Frontend/frontend/src/styles/round-three.css`
- `Finquest_Frontend/frontend/src/styles/tokens.css`
- `Finquest_Frontend/frontend/src/app/(participant)/round-3/layout.tsx`

## Detailed page-by-page visual inventory

The descriptions below focus on what is actually rendered by the live route controller, including secondary views and overlays. This is useful when asking another AI to enhance the current design without guessing from filenames.

### Shared Round 3 frame

The live Round 3 area is a full-width, vertically stacked dark workspace inside the authenticated participant shell. Its own sticky navigation is about 80 px high on desktop (68 px on small screens), with a near-black `#0A0D12` fill, fine translucent gold bottom rule, and soft black shadow. Left side: the uppercase serif title **ROUND III: LIQUIDITY CRISIS**. Center: a small outlined gold location pill, hidden on screens at or below 768 px. Right: a compact clock icon + monospaced **Turn N of 3** badge and an outlined **DASHBOARD** link; on small screens the timer text and dashboard label disappear, leaving icons. The top bar is shared by alert, dashboard, borrower, asset, outflow, review, and verdict views.

Most content pages use the same dark base `#090C10`; cards use `#0E131A` with thin gold-alpha borders, subtle black shadows, and 3–5 px corner rounding. Most page headings are Cinzel; numbers and IDs are JetBrains Mono; minor section tags are Marcellus SC uppercase. Gold (`#C9A24A`/`#EBCF86`) is the interactive accent, warm cream (`#EADFC4`) is body/heading text, muted taupe/blue-gray labels are secondary, green indicates success, and red indicates emergency or loss. Parchment notices are a deliberate light contrast: pale warm paper gradient (`#F0E8CC` to `#E0D4B0`), dark brown ink, a thin inset border, and usually a rotated red/brown seal.

### Page 1 — Crisis alert (`/round-3`)

- **Composition:** viewport-height centered hero under the shared nav; no content sidebar. Most of the background is nearly black, with an oversized circular vault door silhouette behind the center content. The vault uses concentric brass rims/cog detailing and a dim red emergency glow.
- **Atmosphere:** multiple broad red light beams, blurred wall reflections, edge lamps, an ambient red wash, and a dark contrast vignette animate independently. The text remains over a darkened central area so it stays readable.
- **Content hierarchy:** small red bordered alert badge with shield icon; very large uppercase display headline with white-to-gold gradient; a pale parchment directive panel; then a single high emphasis gold CTA.
- **Directive panel:** upper-right angled **EMERGENCY DIRECTIVE** stamp, heading, short crisis explanation, then an inset dark meter with four rows: opening liquidity, red downward outflow caption, animated current cash, and statutory minimum. Opening is gold, current danger value red, legal minimum green.
- **Interaction/state:** opening cash visibly counts down from 1,280 G to the currently loaded value; the **ENTER EMERGENCY TREASURY** action navigates to dashboard. Loading is a separate centered dark screen with a small vault loader, “Awakening the living vault” heading and reconciliation message.

### Page 2 — Treasury dashboard (`/round-3/dashboard`)

- **Canvas and width:** centered content, capped around 1,400 px, with responsive padding. It is a scrollable dark command dashboard rather than a full-bleed image screen.
- **Welcome block:** mission shield badge, large cream serif title, and muted explanatory copy. The current implementation is a simple welcome section, not the unused older hero with a side gauge.
- **Liquidity gauge:** a broad instrument zone directly below the intro. Three aligned metric groups show current balance, required liquidity, and surplus/shortfall with slim vertical gold dividers. Labels are small uppercase Marcellus; values are large JetBrains Mono. A framed horizontal pipe sits below: dark metal casing/endcaps, inner track, animated red/orange/green liquid fill, and a fixed **1,000 G TARGET** marker/flag. A three-part legend below identifies zero, progress/restored state, and statutory target.
- **Track heading:** **TREASURY INTERVENTION TRACKS** at left; **Full Audit Ledger (count)** with book icon at right. It sits above a gold divider.
- **Track cards:** three equal desktop columns with 4 px rounded dark cards, thin gold border and shadow; hover lifts the card and brightens its outline. Each top media band uses a wide cover image with a black gradient overlay. Status sits at top-left and max quota at top-right. Content below includes heading, small track/dept line, muted explanatory text, a dark inset two-column stats block, and action buttons/status at the bottom.
  - Borrower image `/assets/records.jpg`; “AVAILABLE” green check badge; **MAXIMUM 3 AGREEMENTS** quota; agreements done and recovered gold; gold **ENTER STATION** or **VIEW COVENANTS** button. Once actions are staged, **LOCK DECISIONS** appears; locked status becomes green **LOCKED IN**.
  - Asset image `/assets/r3-vault.jpg`; same card structure, **MAXIMUM 3 ASSET SALES**, sold/proceeds values, and Enter/View Auctions CTA; it has its own lock decision state.
  - Final submission image `/assets/ledger.jpg`; lock grayscale/desaturation while unavailable, centered lock/seal icon, status badge and reason text. It becomes colored/available only when both recovery and liquidation tracks have been locked; then **ENTER FINAL REVIEW** appears.
- **Action plan drawer:** fixed/overlay-like panel toward lower-right when queue has items; dark translucent panel with gold outline/shadow. Header has coin icon, plan count, “Uncommitted staging queue,” and clear icon. Middle is a numbered scroll list with action names, amounts/IDs, and remove icons. A valid preview adds a green-tinted liquidity delta block. Footer has Preview Delta (secondary) and Commit Plan (gold, disabled until preview exists / while busy). It is suppressed on alert and review.
- **Audit history overlay:** full-screen dark blurred scrim; a top header with book icon, “Authoritative Audit,” title **Gringotts Treasury History**, and Close control. The body lists receipt revision/time and action names, or a centered empty message.
- **Important access detail:** the dashboard displays Borrower, Asset, and Final Submission cards. Its Borrower and Asset buttons navigate directly to `/round-3/borrowers` and `/round-3/assets`; the defined `/round-3/assets/briefing` screen is not used by this dashboard CTA. There is no visible Outflow Management card/CTA in this dashboard JSX, though outflow routes exist and can be opened by URL/other navigation.

### Page 3 — Borrower inbox (`/round-3/borrowers`, no borrower selected)

- **Layout:** max width about 1,080 px in the latest CSS, centered with wide side margins; six borrower entries form a vertically scrolling, full-width list. At desktop, each row is at least about 92 px tall. At mobile, the list can grow without a fixed max height.
- **Header:** return-to-dashboard button, then small division/station eyebrow and **DEBTOR CORRESPONDENCE TERMINAL** heading. Right/below is a compact portfolio legend: six borrowers, completed agreement quota `/3`, outstanding bullion `1,570 G`.
- **Borrower rows:** flat dark panels divided by thin gold rules (not large floating cards in current CSS). Each row has a colored monogram/avatar block, borrower name and personality descriptor, principal amount aligned right, a one-line last-message preview, bottom status (Pending Review / Active Negotiation / Covenant Sealed) and **Open Correspondence** chevron. Unread communications get a small indicator dot. Sealed entries have a subtle green tint. Hover adds a slightly gold background and left gold inset line.
- **Locked state:** a green-accented read-only banner above the inbox explains that agreements are canonical and the track is locked.

### Page 4 — Individual borrower correspondence (`/round-3/borrowers`, borrower selected)

- **Layout:** nearly viewport-height chat workspace below the shared nav; dark black-green background, no persistent borrower sidebar. Header stays at top; the conversation sheet fills the remaining area and has its own scrolling thread and bottom negotiation instrument.
- **Chat header:** **BACK TO BORROWERS** outlined gold button; compact colored borrower monogram; name and borrower ID pill; glowing green “Owl Link Active” dot plus personality/estate descriptors. Right side shows Total Debt Claim in a compact inset metric and **RETURN TO DASHBOARD** button.
- **Correspondence sheet:** max width about 1,040 px, dark navy (`#0C1016`) panel with fine gold outline, shadow and slight rounding. Its header is an engraved rule framing **GRINGOTTS COVENANT TRANSMISSION**, followed by account, collateral, and standing metadata. This is dark document styling, distinct from the pale parchment notices.
- **Message thread:** vertically scrollable entries show sender and timestamp, body text, and borrower signature for debtor messages. Newest message is visually distinguished. Bank and borrower entries have separate styling. A quill-style typing row with animated gold dots appears during simulated replies.
- **Negotiation outcomes:** accepted agreement creates a prominent green/gold official covenant-sealed card with upfront bullion amount; rejected terms create a red rejection stamp/card; counteroffer creates an alternate-term codicil with proposed cash, interest and months plus an accept-counteroffer button. Quota/locked notices appear above thread when needed.
- **Bottom instrument:** when not sealed, a fixed/scrollable bottom drawer contains either three dialogue choice cards (**Inquire Liquidity**, **Propose Concessions**, **Formal Settlement**) or offer controls. Offer view has Conservative/Balanced/Aggressive preset pills and controls for immediate payment, interest and repayment period, with send-offer CTA and calculated values. Once a covenant is sealed, this instrument disappears. On mobile, the back button and dashboard button collapse to icon-only; debt metric and some borrower metadata are hidden; the correspondence and drawer become a vertically constrained single-screen layout.

### Page 5 — Asset catalogue (`/round-3/assets`)

- **Layout:** max width around 1,360 px, centered, page padding. Header is a flex row that wraps; catalogue grid changes from four columns to three, two, then one as viewport narrows.
- **Header:** return-to-dashboard button above/sibling to eyebrow **Track 02 · Distressed Sales**, large **CHAMBER OF LAST RESORTS · ASSET CATALOGUE** title and one-line descriptive copy. Right side holds two compact dark metric chips with gold border and icon: investigation credits (`n / 5 REMAINING`) and liquidation quota (`n / 3 MAXIMUM SALES`). Credit value is amber/gold; quota is blue, turning red at limit.
- **Product cards:** four-column desktop grid with 22 px gaps. Dark `#101317` cards have restrained gold border, slight rounding, and hover lift/zoom. Top image uses 16:10 crop plus dark bottom gradient. Overlay badges show NOT INVESTIGATED or green INVESTIGATED; staged assets gain an AUCTION STAGED stamp. Below image: small uppercase category, asset name, book value and net proceeds in paired columns, then full-width **INVESTIGATE** / **VIEW DOSSIER** button with eye and chevron. Sold cards are visually marked and cannot be re-staged.
- **Track locked state:** full-width green check banner above grid; catalogue can still be browsed read-only.

### Page 6 — Asset investigation dossier (asset selected from catalogue)

- **Layout and styling:** full dark screen backdrop with a document-like asset record as the focus, rather than a side drawer. The dossier combines Gringotts official record styling with actual asset photography. Confidential and auction-order stamps can sit on top of the record.
- **Masthead:** institution name, **ASSET INVESTIGATION RECORD**, document reference, status, file-copy meta, and a compact asset photo on the right.
- **Asset facts:** large asset name; structured multi-row facts for category, book value, net proceeds, tag, origin, vault location, collateral status, distressed discount, and settlement. Narrative description follows, then technical/specification rows.
- **Investigation section:** **CONFIDENTIAL INVESTIGATION RECORD** title and **UNSEAL RECORD (−1 CREDIT)** gold action. Three clue rows cover ownership/legal record, market intelligence, and financial history. Sealed clues are redacted/marked SEALED; when unsealed, they switch to REVEALED and text types in with an ink effect. Findings appear after investigation, with summary, proceeds vs book value/loss, risk and recommendation. Remaining-credit count and read-only lock note appear near the bottom.
- **Footer actions:** **BACK TO ASSET CATALOGUE** secondary button, plus **PROCEED TO LIQUIDATION DECISION** gold button (or staged/quota state). Investigation does not itself sell the asset.
- **Liquidation confirmation:** separate centered modal over a dark blurred scrim. Inside is a pale parchment auction-order sheet with asset name, net proceeds, book value, permanent concession/discount, instant settlement, irreversible-sale warning, and gold **CONFIRM & STAGE SALE** / muted **CANCEL** actions.

### Page 7 — Asset briefing (`/round-3/assets/briefing`)

This is a defined but currently bypassed intro route. It uses the standard dark content frame and a centered station-intro card. Header row has return-to-dashboard control and **TREASURY ASSET DISPOSAL VAULT** department label. Centered body: outlined icon box, **Asset Liquidation Briefing**, subtitle **Chamber of Last Resorts**, pale parchment rules panel with four bullets (distressed sales, irreversibility, book value vs proceeds, strategic loss), then a large gold **PROCEED TO ASSET VAULT** button. The current dashboard enters the catalogue directly, so this page is not part of the default click flow.

### Page 8 — Outflow briefing (`/round-3/outflows/briefing`)

Defined intro route using the same station-intro visual template: return button and **EXPENDITURE CONTROL & SPECIAL CREDIT** tag; icon box; **Outflow Management Briefing** heading; **Depositor Panic Hall** subtitle; pale paper **Expenditure Scheduling Rules** notice with four bullets; and a gold **PROCEED TO EXPENDITURE CONTROLS** CTA. Rules mention eligible deferrals, statutory protections, future obligations, and an emergency facility. This route is not represented by a visible intervention card on the current dashboard.

### Page 9 — Outflow workspace (`/round-3/outflows`)

- **Header:** return-to-dashboard button on left, eyebrow **Station 03 · Expenditure Controls**, and large uppercase **DEPOSITOR PANIC HALL & OUTFLOW CONTROL**.
- **Main layout:** two columns on wide viewports: a large left ledger card and narrower right facility card. Both are dark navy panels with gold-tinted 1 px borders and square corners.
- **Ledger:** heading **Eligible Expenditure Deferrals** and uppercase helper “CASH PRESERVED NOW vs. FUTURE OBLIGATION.” A five-column table labels control measure, immediate cash saved, future obligation, consequence, and action. Three rows cover Marble Hall Dome Renovation (+110 G), Goblin Staff Seasonal Hazard Bonus (+65 G), and Subterranean Cart Track Repair (+75 G), each with a small descriptor, deferred obligation and consequence. The amounts are gold monospace; activate buttons change from muted outlined to green **ACTIVATED** state. A red-tinted statutory-protections notice sits below the table.
- **Facility card:** landmark icon, **Goblin High Council Discount Window** heading, explanatory copy, two inset stats (300 G limit, 4.5% per turn), and full-width gold draw button. After draw, button is replaced by a green check line showing `+250.0 G Drawn into Action Plan`.
- **Responsive:** implementation has a fixed two-column desktop grid; the design handoff should account for needing this dense table and facility panel to stack or reflow on narrow screens.

### Page 10 — Final treasury review (`/round-3/review`)

- **Layout:** standard page padding, return action/header, then a centered review column capped around 900 px. Heading area has eyebrow **Round III · Audit Clearance** and **FINAL TREASURY AUDIT STATEMENT**.
- **Document:** wide pale parchment panel with dark brown text, inset rules and rotated **AUDIT READY** stamp. It explains that submission permanently locks the canonical ledger.
- **Status metrics:** dark translucent inset strip with three columns: current liquidity, statutory requirement, and status. Values are monospaced; status switches between green **MINIMUM MET** and red **SHORTFALL ACTIVE**.
- **Decision summary:** three vertically stacked pale translucent boxes, each with numbered serif heading, short explanation, and staged action count: borrower recoveries, asset liquidation, and outflow/facility actions.
- **Submit/confirm:** centered wide gold **SUBMIT FINAL STRATEGY** button. It opens the shared dark blurred modal with shield icon, **Confirm Final Submission?**, irreversible-lock explanation, gold official-submit CTA and secondary return-to-review CTA. On confirmation, a tilted green double-border **ORDER FILED — LEDGER LOCKED** stamp appears, then the app navigates to verdict.

### Page 11 — Verdict (`/round-3/verdict`)

- **Composition:** vertically and horizontally centered dark card, max width ~680 px, deep shadow and fine gold frame. Gold Gringotts wax seal sits above a large outcome title.
- **Success/failure:** success headline is glowing green; failure is glowing red. Narrative text is warm cream and explains whether convertibility was preserved or suspended.
- **Metrics:** four equal dark cells divided by thin gold lines: Final Liquidity, Requirement, Final Revision, Total Actions. Labels are tiny muted uppercase; figures are gold monospace.
- **Actions:** paired buttons below: outlined/dark **Review Simulation** with rotate icon, and gold **Return to Dashboard** with outbound icon. On a narrow screen the four cells and buttons need sensible wrapping; the current stylesheet describes the desktop four-column arrangement.

### Shared/conditional overlays and states

- **Action planner:** a floating queue described under dashboard can also remain visible on borrower, assets and outflows pages while actions exist; it is excluded from review and alert. It communicates uncommitted actions distinctly from committed audit history.
- **History ledger:** only opens from the dashboard’s Full Audit Ledger control; shows canonical receipts in a dark overlay.
- **Asset sale confirmation:** only opens from dossier after the player chooses to proceed; its parchment visual is intentionally different from dark app panels.
- **Final submission confirmation:** only opens on review; irreversible decision dialog, then filed stamp and verdict transition.
- **Lock/quota states:** borrower and asset tracks use green read-only banners; individual borrower quota has a lock warning; sold assets are stamped; exhausted credits/quota change action labels and disabled states. Keep these state cues legible if redesigning.

### Current design inconsistencies to know before redesign

- The Round 3 stylesheet contains older UI systems (a switcher strip, a separate persistent liquidity strip, a gauge dial, alternate living-bank world/station panels, and earlier asset-detail styles) that are not rendered by the current `LivingVaultGame` page flow. Do not describe these as currently visible unless the implementation is intentionally changed to use them.
- The current live dashboard is a welcome + pipe gauge + three image cards. Some older CSS still describes a dashboard hero or different gauge and may mislead a visual-only inspection.
- Asset and outflow briefing pages exist, but dashboard actions currently bypass asset briefing and do not visibly link to outflows. Distinguish route existence from the normal user flow when proposing navigation changes.
- The visual system intentionally alternates dark operational panels with light parchment documents. A redesign should make this contrast feel deliberate rather than flattening every surface to one treatment.

