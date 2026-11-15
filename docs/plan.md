# FinQuest — Project Plan

## 1. Module Overview
**FinQuest** is a Harry Potter–themed **FinTech + Data Science competition** set at **Gringotts Wizarding Bank**. Teams act as Gringotts financial investigators. They receive banking datasets, analyze financial problems using Python (primarily Pandas and NumPy), submit evidence-backed solutions, and make decisions whose consequences carry into later rounds.

**Goal:** Test data analysis, financial reasoning, risk assessment, and crisis decision-making—not build a real bank. Each team starts with the same scenario and datasets, but its decisions create a separate simulation state.

## 2. Story Overview — The Gringotts Chronicles
Gringotts' ledgers become unreliable, unusual transfers appear, and wizarding customers begin losing confidence. **Hermione** helps uncover suspicious transactions linked to **Morsmordre Holdings**. **Dumbledore** assigns the teams to protect the wizarding economy, while **Snape** sends cryptic clues. **Voldemort** is secretly attempting to control the flow of gold and weaken Gringotts—not simply rob its vaults. The investigation, lending decisions, and eventual crisis form one connected story.

## 3. Competition Rounds

### Round 1 — The Cursed Ledger
- **Story:** Hermione discovers corrupted Gringotts records and a suspicious transfer pattern.
- **Task:** Analyze a provided CSV dataset; detect duplicates, missing/invalid values, inconsistent balances, and suspicious transactions.
- **Submission:** Python code plus structured findings (e.g., JSON/CSV) and a short explanation/evidence.
- **Outcome:** Investigation findings and possible clues inform Round 2. Teams that miss a clue still receive enough baseline information to continue.

### Round 2 — The Dark Lord's Treasury
- **Story:** Gringotts must fund legitimate wizarding needs, but a disguised Voldemort-linked applicant may be involved. Snape supplies hints.
- **Task:** Analyze loan-application data and allocate **up to 400 Galleons** against **650 Galleons requested**, using interest-free lending rules, repayment capacity, and risk.
- **Submission:** Structured approve/partial/reject decisions, amounts, justification, and optional analysis code.
- **Outcome:** Decisions are saved separately for each team and affect its Round 3 risk, exposure, and available resources.

### Round 3 — The Siege of Gringotts
- **Story:** Voldemort triggers a common bank crisis involving withdrawals, threatened vaults, and emergency needs—even if no team funded his organization.
- **Task:** Stabilize liquidity and select financially justified actions (such as emergency funding, selling investments, recovering loans, or securing vaults), under fixed costs and constraints.
- **Submission:** Chosen actions, final financial position, calculations, and rationale.
- **Outcome:** A Gringotts stability evaluation based on sound financial decisions, not just maximum cash. Good recovery choices can mitigate earlier mistakes.

## 4. Participant Experience
- Gringotts-themed **Banking Investigation Dashboard** with mission briefs, dataset downloads, a ledger viewer, loan/risk views, and a crisis action board—not a full production banking application.
- In-browser Python editor (e.g., Monaco) with **Run Code**, read-only output/error console, and separate **Submit Solution** action. No interactive shell or `pip install` terminal.
- **Snape's sealed clues**, timed story messages, and short optional cinematic transitions between rounds. Videos must be compressed, skippable, loaded on demand, and have static-image fallbacks; round access must never depend on video playback.
- Auto-save of drafts, server-controlled deadlines, final submission locking, and recoverable failure states.

## 5. Evaluation & Fairness
- **Automatic checks:** Output format, cleaned-record IDs/values, financial calculations, lending limits, liquidity rules, and deterministic simulation outcomes against organizer-approved reference results.
- **Judge review:** Reasoning, suspicious-pattern evidence, methodology, strategic trade-offs, and explanation. Different valid strategies can earn strong marks.
- Every team faces the same baseline scenario; team-specific consequences derive from its recorded choices. Exact rubrics, action effects, hint rules, and tie-breakers will be set in a competition rulebook before launch.
- **Run** gives execution output/errors for debugging; **Submit** creates an official submission for evaluation. Code output alone does not prove the method is genuine; judges can review source and evidence.

## 6. Technical Architecture
| Layer | Planned technology / role |
| --- | --- |
| Frontend | Next.js + TypeScript, Tailwind CSS, shadcn/ui, Monaco editor; light animations |
| Backend | Python FastAPI: authentication/authorization checks, round controls, financial logic, evaluation orchestration |
| Code execution | Isolated, resource-limited Python workers with Pandas and NumPy; Matplotlib **optional/unconfirmed** |
| Database | Supabase PostgreSQL: teams, members, rounds, challenges, submissions, team decisions, simulation state, scores/reviews, audit logs |
| File storage | Private Supabase Storage: reference datasets, submitted `.py`/`.ipynb` files, CSV/JSON outputs, reports, and optional media |

**Code-run flow:** Editor → FastAPI → evaluation queue → isolated Python runner (read-only dataset) → output/results → FastAPI → participant console and, on official submission, saved evaluation. Never execute participant code directly inside the API server or give it database credentials/network access.

**Dataset policy:** Banking records (transactions, loan applications/history) are provided as **CSV/Excel datasets**, not duplicated into bank-account/transaction PostgreSQL tables without a concrete need. Keep originals immutable; store team decisions, submission metadata, scores, and state in PostgreSQL. Later datasets might be **10K–100K+ rows**, but **dataset size is not finalized**; develop with small mock data for now. Use paginated/virtualized previews rather than rendering whole datasets in-browser.

## 7. Organizer Admin Panel
Organizers can register/manage teams, upload and schedule datasets, write questions and clues, open/close rounds, trigger story events, see submissions and execution status, enter judge scores, and review an audit trail. Unreleased clues, answer keys, and scoring internals stay private.

## 8. MVP Build Order
1. Finalize question formats, expected outputs, scoring rubric, fixed scenario mathematics, and mock datasets.
2. Build team access, round dashboard, dataset delivery, and code editor/output console.
3. Implement secure code-run and official submission pipeline, plus judge review.
4. Connect Round 2 decisions to Round 3 per-team simulation; dry-run full three-round journeys.
5. Add admin-triggered clues, cinematic events, protections, and performance testing.

## 9. Out of Scope for Now
- Public/live leaderboard.
- Hidden evaluation dataset.
- Separate practice/tutorial round.
- Full banking transaction infrastructure or real-money processing.
- Participant package installation, interactive operating-system terminal, or unrestricted code execution.
- Final large-dataset specification and Matplotlib-based EDA until confirmed.

> **Working principle:** Build a fair, interconnected competition engine first; use the Harry Potter narrative and visuals to make financial decisions feel like actions that change the Gringotts story. For public use of official Harry Potter names, characters, and imagery, confirm appropriate IP permissions or use an original wizard-bank adaptation.
