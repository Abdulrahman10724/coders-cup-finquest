# Phase 6 Financial Rulebook

Round 3 starts only from a team's immutable finalized Round 2 baseline. The baseline supplies the finalized contract, borrower exposures, allocated loans and unused Round 2 reserve. No client-supplied score, rate, cash balance or borrower exposure is trusted.

The Phase 6A test ruleset has four chapters: Withdrawal Run, Credit Recovery, Vault Liquidity, and Final Reckoning. Chapter progression/consequences are intentionally not implemented until their authored rules exist.

Permitted actions are: pay a valid outstanding withdrawal, recover no more than the inherited exposure for a real baseline borrower, sell an unsold/unpledged authored asset at its server-authored proceeds, use emergency financing inside its authored limit (with the authored rate), or commit available liquidity to security. Restricted cash is reported but never spendable. Every liquidity spend must remain above the authored reserve floor.

All money is `Decimal` in the engine and `numeric(20,4)` in PostgreSQL. Financing costs use explicit half-up rounding to four decimal places. A preview is non-persistent. A commit is atomic, revision-checked, idempotent, and writes immutable before/after snapshots plus ledger entries. Delayed asset-sale proceeds remain pending until a later authorized settlement transition; encumbered or pledged assets cannot be sold.

Phase 6B adds one living-bank accounting model: internal routing conserves principal; fees, payments, collection costs and defenses consume both canonical liquidity and the configured vault balance; financing adds net cash and a matching liability; principal recovery reduces exposure only on settlement; auction/recovery proceeds credit cash only on their logical settlement turn. Financing capacity is cumulative. Turn processing order is transfers, auction settlements, borrower collections, financing maturities, event release and deterministic threat resolution.
