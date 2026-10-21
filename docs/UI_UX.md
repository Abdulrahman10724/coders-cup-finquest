# FinQuest — UI/UX Design Plan

## 1. Design Vision
FinQuest is a **laptop-only**, Gringotts-inspired FinTech + Data Science competition interface. The feel is **premium, cinematic, mysterious and magical**, while the working areas remain clear and professional. The story should feel like an unfolding wizarding-world financial mystery—not a conventional banking dashboard with decorative characters.

**Design balance:** ~70% usable fintech workspace, 20% wizarding-bank atmosphere, 10% cinematic storytelling.

## 2. Platform & Layout
- **Target:** laptop/desktop web browsers only. No mobile layout or mobile-specific build in scope.
- Design primarily for **1366×768 and 1440×900**; test 1920×1080 and smaller laptop browser windows.
- Fixed/collapsible side navigation, spacious content panels, sticky mission/timer context where helpful.
- Code editor and data explorer should use available screen space; support resizable code/output panes and paginated or virtualized data tables.
- Keep essential controls visible and keyboard-accessible. Avoid interactions that rely only on hover.

## 3. Color Tokens
| Role | Hex | Usage |
|---|---|---|
| Main background | `#0B0D10` | Global dark base |
| Secondary surface | `#15191D` | Cards, workspace and navigation |
| Primary antique gold | `#D4AF37` | Main accents, key CTA, round markers |
| Muted gold | `#C8A96B` | Borders, ornaments, highlights |
| Parchment | `#E8DCC2` | Story messages, letters, clue panels |
| Primary text | `#F5F1E8` | Headlines and main copy |
| Secondary text | `#B8B1A5` | Labels and supporting copy |
| Emerald | `#355E52` | Positive states, investigation/round 2 highlights |
| Dark crimson | `#7A1F1F` | Threats, suspicious alerts and round 3 crisis |

Do not make every surface gold or textured. Gold is an accent; tables, code and dense content require solid high-contrast surfaces. Use accessible contrast rather than relying on color alone.

## 4. Typography & Components
- **Display headings:** elegant cinematic serif, Cinzel-style; especially landing, plot chapters and round transitions.
- **Body, inputs and navigation:** Inter/Manrope-like readable sans-serif.
- **Code and numeric data:** clear monospaced font with aligned figures.
- Components: subtle engraved gold borders, restrained vault/seal motifs, clean financial cards, parchment story modals, clear status indicators.
- Primary actions: antique-gold emphasis; secondary actions: dark surface with restrained gold border. Danger actions/alerts: crimson reserved for meaningful risk.
- Avoid cartoonish icons, constant glowing borders, ornate data-table backgrounds or visual noise.

## 5. Core Screens
1. **Landing / Enter Gringotts:** grand bank/vault atmosphere, FinQuest identity, concise premise, clear Enter Gringotts action.
2. **Pre-Round-1 Story Intro:** initial plot explaining the crisis before participants begin.
3. **Main Dashboard:** team identity, current mission, round progress/availability, timer, relevant announcements, entry points to workspace, dataset and clues; no leaderboard in current scope.
4. **Dataset Explorer:** searchable/filterable, paginated or virtualized transaction/loan views; download the supplied CSV/Excel data; clear column labels.
5. **Python Workspace:** Monaco-style editor, Run Code, Submit Solution, read-only stdout/stderr console; optional future output artifacts (CSV, PNG). No full shell or package-install terminal.
6. **Clue & Character Messages:** Hermione analysis notes; Snape's sealed hints; Dumbledore mission directives.
7. **Submissions:** evidence/code upload, validation/status, success confirmation and finalized-submission state.
8. **Round Transitions:** atmospheric but skippable event scenes; gold → emerald → crimson accents by round.
9. **Organizer Admin:** operational, readable control panel for rounds, clues, story events, dataset releases, submissions and reviews; use the same design tokens with less ornamentation.

## 6. Opening Plot: Before Round 1
Preferred approach: **lightweight motion-story sequence** (animated stills and text), with the option to introduce a short compressed cinematic video later.

Suggested beats:
1. Establish Gringotts: towering banking hall / secured vault.
2. Show corrupted ledger entries and missing gold.
3. Hermione identifies the first unusual transaction pattern.
4. Dumbledore issues an urgent warning and summons the teams.
5. A shadowy Dark Mark / mysterious network foreshadows Voldemort's plot.
6. **Begin Investigation** enters Round 1: *The Cursed Ledger*.

Use concise on-screen text, subtitles/captions for important exposition, optional sound, visible **Skip Intro**, and a replay option in the mission area. The round must unlock even if media fails to load.

## 7. Round Visual Identities
- **Round 1 — The Cursed Ledger:** antique gold, dim ledger-room mood, parchment evidence, Hermione's investigation. Priority is transaction/data clarity.
- **Round 2 — The Dark Lord's Treasury:** restrained deep emerald accent, loan documents, risk indicators and Snape's cryptic messages. Decisions and justifications are visually central.
- **Round 3 — The Siege of Gringotts:** limited crimson emergency lighting, financial crisis alerts and vault-security imagery. Show liquidity, exposure, actions and calculated consequences clearly.

Retain the same global layout, typography and surfaces across all rounds. Accent changes should never feel like an entirely different app.

## 8. Cinematic Interaction & Performance
- Only trigger major visual effects at story openings, clue reveals, vault unlocks and round transitions.
- Use lightweight CSS transforms/opacity and optimized still assets for common UI interactions.
- Optional cinematic clips: compressed MP4/WebM, poster fallback, lazy loading/preloading only when useful, Skip and mute controls.
- Avoid continuous heavy 3D/particle/video backgrounds in dashboard, tables and Python editor.
- Media is presentation only; timer, round status and submissions are controlled by the backend, never blocked by animation.
- Respect reduced-motion preferences and test on typical participant laptops.

## 9. Interaction & UX Rules
- Clear separation between **Run Code** (debug/output, no official grading) and **Submit Solution** (official submitted version).
- Provide visible execution states: queued, running, completed, failed/time-out; show understandable errors.
- Offer evidence attachments and concise submission confirmation; allow edits only under explicit round rules.
- Autosave drafts where feasible; use server-side deadlines and reliable submission timestamps.
- Hints can have an explicit score penalty if organizers choose, but essential information should be accessible fairly to every team.
- Financial states must indicate values, units (Galleons), changed values and reasons—do not rely on green/red alone.
- Round 2 decisions persist per team and visibly influence Round 3 conditions.

## 10. Design Guardrails & Out-of-Scope
- **In scope:** laptop-only Gringotts UI, story intro, rounds, code workspace, dataset viewer, clues, submissions, admin, event-driven cinematic transitions.
- **Not in current scope:** mobile-specific screens, leaderboard, hidden evaluation dataset, practice round, full bank/payment system, full browser terminal, always-on 3D.
- **Dataset plan:** small mock dataset during design/dev; final 10K–100K+ sizing to be decided later; UI should be architected for large data without rendering all rows at once.
- **Rights note:** exact Harry Potter names, character likenesses, logos and movie assets for a public event may require appropriate permission/licensing; use original fantasy-inspired art where necessary.

## 11. Design Handoff / Acceptance Check
Before frontend implementation, review high-fidelity laptop mockups of the **Landing, Story Intro, Main Dashboard, Dataset Explorer, Python Workspace, Snape Clue Modal, Submission State, Round Transition and Admin**. Verify typography, contrast, 1366×768 usability, readable financial tables, performance fallback and consistent round accents.
