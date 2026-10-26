# FinQuest Phase 5C Visual and Interaction Guide

## Visual system

Round 2 uses the existing FinQuest tokens rather than a new dashboard theme:

- Primary/background: `#090C10`, workspace `#0D1117`, navigation `#0A0D12`.
- Surfaces: `#0E131A`, `#11161D`, `#161C24`, selected `#18202B`.
- Antique gold: `#C9A24A`; highlight `#EBCF86`; dim bronze `#9C7C34`.
- Text/parchment: `#F0EDE6`, `#EADFC4`, secondary `#A99F88`, quiet `#7B8794`.
- State colors remain semantic: danger `#D64545`, warning `#D97706`, success `#55C57A`. They are always paired with text/icon/state labels.
- Cinzel is used for institutional display copy, Spectral for reading, Marcellus SC for labels, and JetBrains Mono for official numeric values.

The visual character is a dense Gringotts investigation desk: thin engraved rules, ledger grids, seals, parchment evidence, and restrained gold focus. It intentionally avoids a generic card dashboard and avoids green-dominant styling.

## Screen structure

### Cinematic

- Full-viewport art with a dark vignette and a single text block.
- Five backend-informed scenes.
- Back, Next, scene dots, and Skip are always present.
- The last Next action reads “Enter treasury.”
- Reduced-motion users get a static scene and manual navigation.

### Workspace

1. Command bar: Round identity, borrower selector, notebook.
2. Left investigation rail: ordered tool registry with available/locked state.
3. Main ledger: borrower context, selected investigative tool, then loan allocation draft.
4. Right treasury rail: backend-saved totals, reserve, revision, save/validate, finalization, contract seal.

At widths below 1024px the tool rail becomes an off-canvas drawer. Below 768px the treasury rail moves below the main content, command actions compact, comparisons stack, tables scroll horizontally, and allocation cards form one responsive column. No interaction is hidden solely because of viewport width.

## Core interaction rules

- Changing an allocation marks the screen “unsaved”; previously saved backend totals stay visible but are explicitly labeled stale.
- “Save & validate draft” is the only operation that updates official totals.
- Invalid numeric syntax is blocked locally; all financial/business rules remain backend-authoritative.
- Finalize stays disabled while edits are unsaved and requires confirmation. A returned contract disables editing and shows an immutable seal.
- A locked tool shows no content preview.
- A tool/open/document interaction records only the supported receipt action.
- Every evidence chip uses the returned title/provenance; participant interpretation is never relabeled as verified evidence.
- Empty arrays produce an honest empty state, not sample data.
- Errors are retained in context with retry/reload guidance; revision conflicts are never silently retried as overwrites.

## Tool-specific interaction

- Veritaserum: compare columns; missing verification remains visibly distinct from a numeric difference.
- Pensieve: the SVG chart is supplemental; a semantic exact-value table is always present.
- Records: each click requests a fresh 60-second signed URL and opens it in a separate safe context.
- Map: keyboard-focusable graph nodes and an equivalent connection list; node position carries no meaning.
- Balance: first action loads backend-approved inputs/calculation; only fields marked participant-editable can change.
- Time-Turner: select two to five saved strategies to compare; Restore has a confirmation and revision contract.
- Hearing: each released question can be asked once per official transcript; the answer is labeled official authored testimony, not verified fact.
- Audit: statuses are Unreviewed, Confirmed by team, Concern, and Not applicable; required evidence gates save.
- Clues: only released clues appear; opening a seal writes an idempotent read receipt.
- Notebook: a right-side modal drawer records team observations and selected authorized evidence.

## Accessibility

- A skip link targets the treasury main region.
- Controls use native buttons, labels, fieldsets, tables, and `aria-live` notices.
- Touch targets are at least 44px for primary cinematic/navigation controls.
- Graph nodes support Enter/Space and have an accessible list alternative.
- Focus uses the existing high-contrast antique-gold ring.
- `prefers-reduced-motion` removes cinematic push/reveal, shimmer, spin, drawer transition, and decorative animation.
- Color is not the only carrier for locked, warning, verified, saved, or finalized states.

## Authoritative data boundaries

- Scenario amounts, borrowers, units, limits, reserve, and policy come from `/round-2/scenario`.
- Draft calculations come from `/round-2/draft`.
- Tool availability and tool content come from `/treasury/*`.
- The frontend lays out charts/networks but does not derive official relationships, totals, risk, guilt, or outcomes.
- Exact monetary values remain strings through the API client and React state.
