# Phase 7 Submission Review Guide

Navigate to `/admin/submissions`, select a team, then open the Round 1, Round 2 or Round 3 section.

## Round 1

The API returns finalized `submissions` records joined to question and dataset versions. Code and structured answers are read-only. Opening review never runs submitted Python. If no finalized row exists, the response is an empty list rather than a draft presented as final.

## Round 2

The API returns the latest immutable `loan_contracts` record and its borrower lines. It includes treasury totals, justification/evidence references, content/scenario identity and finalization time. Investigation drafts are not substituted for a missing sealed contract.

## Round 3

The API returns the latest team game session, immutable financial ledger entries in sequence order, and chapter results. Review reconstructs history by reading records and never mutates or replays the live session.

## Current UI boundary

The current viewer presents exact authoritative JSON in expandable, round-separated sections. Dedicated syntax highlighting, artifact download controls, allocation charts and graphical read-only replay remain planned. Those presentation gaps do not authorize direct database editing.
