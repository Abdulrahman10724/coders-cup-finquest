# Phase 7 Team Credentials Security

## Identity model

New Phase 7 teams use exactly one Supabase Auth user and one shared password. The generated internal Auth email is `<login-id>@teams.finquest.invalid`; participants type only the Login ID. One `team_members` row binds that Auth identity to exactly one team. Human captain/member names live in `team_roster` and are not login accounts.

Legacy individual accounts remain compatible and are not destructively migrated automatically.

## Issuance

- Passwords use Python's cryptographic `secrets` generator.
- The value is returned only in the successful create/reset response.
- The printable slip is rendered locally from that one response.
- No password is written to PostgreSQL, audit logs, URLs or general exports.
- Closing the slip loses the value by design. Recovery means rotation, not retrieval.

## Reset

An Organizer/Super Admin confirms reset. FastAPI uses the server-only Supabase service role to replace the password, updates issuance metadata and appends a safe audit record. Team IDs, submissions, contracts, Round 3 state and evidence remain unchanged.

## Known platform verification item

Password replacement invalidates the old password for new authentication. Revocation timing for already-issued refresh/access tokens must be tested against the configured Supabase project; the current implementation does not claim immediate global session revocation.

## Operational rules

- Never place `SUPABASE_SECRET_KEY` in frontend environment variables.
- Do not screenshot or copy credential slips into general reports.
- Do not create member-specific Auth users for Phase 7 teams.
- Rotate credentials whenever disclosure is suspected.
