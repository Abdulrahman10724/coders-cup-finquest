# Round 3 borrower recovery — how to test it

This guide uses the folders that are already in the project. Commands are for PowerShell. Run them yourself. A migration is not applied by reading this file.

You need two terminals for the live app: one for FastAPI and one for Next.js.

## 1. Backend terminal

Open PowerShell.

```powershell
cd "C:\Users\F I ENTERPRISES\Desktop\coders-cup-finquest\Finquest_backend"
```

`cd` moves into the Python API project.

Create the virtual environment once, then install the locked packages. This installs FastAPI, the database driver, the Supabase client, and pytest. It does not start the server.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
```

If `py -3.13` is not recognized, use the Python 3.13 installer, then run the two lines again. The API is tested on Python 3.13.

## 2. Environment file

The API reads the repository root `.env`, then `Finquest_backend\.env`, then `Finquest_backend\.env.local`.

Copy the example if you do not already have a local file:

```powershell
Copy-Item .env.example .env.local
```

Open `.env.local` and replace the placeholders. You need:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `DATABASE_URL`

`DATABASE_URL` is the direct or session-pooler Postgres URI from Supabase, normally port 5432, with `sslmode=require`. Do not put the database password in the frontend. Borrower recovery does not add any new variable names.

The frontend example is `Finquest_Frontend\frontend\.env.example`. Its local file needs the public Supabase URL and publishable key, plus the API base URL already used by the app. Do not put the service-role key there.

## 3. Apply the database migrations

Still in `Finquest_backend`. This is the command the repository already uses. It checks the project, then applies every SQL file in `supabase\migrations` that is not yet recorded. It includes the three borrower files:

- `20261112000200_round3_borrower_negotiation.sql` creates the tables, limits, and security.
- `20261112000300_round3_borrower_seed.sql` inserts the six borrowers and assigns them to active teams.
- `20261112000400_round3_borrower_scoring.sql` inserts the 0.50 / 0.30 / 0.20 weights.

Check first:

```powershell
.\.venv\Scripts\python.exe -m scripts.migrate --check
```

Apply:

```powershell
.\.venv\Scripts\python.exe -m scripts.migrate --apply
```

`--check` only reports what would change. `--apply` runs the pending SQL inside the guarded migration runner. Do not drop the database to retry a file. If a migration fails, read the error, fix the SQL in a new file, and apply again.

These borrower migrations were written in the repository. They are not applied until this command succeeds against your Supabase project.

## 4. Confirm the tables exist

In the Supabase SQL editor, run:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name like 'round3_borrower%'
order by table_name;
```

You should see the borrower, assignment, session, message, question, offer, counteroffer, negotiation turn, agreement, scheduled payment, score, decision, and scoring weight tables. `round3_team_loan_overrides` is created by the same schema migration.

Then:

```sql
select borrower_id, name, outstanding_debt, recovery_benchmark
from public.round3_borrowers
order by sort_order;
```

Six rows should appear, from Elara Vance at 80,000.0000 G through Dorian Blackwood at 110,000.0000 G. Rowan's inflow text in the seed mentions 40,000 G and three weeks.

```sql
select team_id, borrower_id
from public.round3_borrower_assignments
order by team_id, borrower_id;
```

Active teams that existed when the seed ran have six rows each. A team created afterwards is absent until you assign it.

## 5. Start FastAPI

In the backend terminal:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

This starts the API and reloads it when Python files change. Leave the window open.

- Health: [http://127.0.0.1:8000/api/v1/health](http://127.0.0.1:8000/api/v1/health)
- Swagger: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

Swagger is available when `APP_ENV` is not `production`. Open the **round-3-borrower-negotiation** tag.

The borrower routes require a logged-in participant token. In Swagger, choose **Authorize** and paste the Supabase access token. Swagger adds the Bearer scheme for you. Calling a route without it returns 401.

A practical first call is `GET /api/v1/round-3/borrowers`. The response lists only that team's assigned borrowers. `POST /api/v1/round-3/borrowers/rowan-thorne/greeting` starts Rowan. Repeat it and the API returns 409. `POST /api/v1/round-3/borrowers/rowan-thorne/questions` with `{"question_id":"incoming_payments"}` returns the fixed 40,000 G answer. A fourth different question returns 409.

Organizer routes are under **round-3-borrower-admin**. They return 403 unless the user is in `private.organizer_roles`.

## 6. Start Next.js

Open a second PowerShell window.

```powershell
cd "C:\Users\F I ENTERPRISES\Desktop\coders-cup-finquest\Finquest_Frontend\frontend"
npm install
npm run dev
```

`npm install` downloads the frontend packages once. `npm run dev` starts the site. The project prints a local address, usually [http://localhost:3000](http://localhost:3000). If that port is busy it uses another port, such as 3001. Use the address printed in that window.

Sign in as a participant, open Round 3, and enter the borrower station. You should see the assigned names, not the old local mock characters. Send a greeting, click a response, optionally ask a question, proceed, submit one offer, and read the score panel after the file closes. The numbers come from the API response.

## 7. Run the automated tests

Backend, from `Finquest_backend`:

```powershell
.\.venv\Scripts\python.exe -m pytest -q tests/test_borrower_negotiation.py
```

`pytest` runs the borrower tests without Supabase. They use an in-memory store. The file covers the greeting, choices, zero through four questions, one offer, unaffordable cash, accept, reject, counteroffer, both negotiation turns, a third turn, team isolation, hidden fields, weights, the Round 2 import hook, the full Rowan scenario, and the migration text.

The full suite is:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Frontend, from `Finquest_Frontend\frontend`:

```powershell
npm test -- tests/borrower-negotiation.test.tsx
```

`npm test` runs Vitest. This file checks that the desk renders the API borrower, sends the greeting, and shows the backend score. It does not calculate a score in the browser.

All frontend tests:

```powershell
npm test
```

## 8. The full scenario the backend test plays

The test `test_full_rowan_scenario_matches_the_score_formula` does this with no network:

1. Build a team and assign the six borrowers.
2. Read the inbox.
3. Open Rowan Thorne.
4. Send the greeting.
5. Choose the workable arrangement.
6. Ask about incoming payments and upcoming obligations.
7. Proceed to the offer.
8. Submit 26,000 G total, 7,000 G now, two instalments of 9,500 G from 6 December 2026.
9. Receive his 31,000 G counteroffer.
10. Use both negotiation opportunities. The second is the 30,000 G compromise.
11. Check the positive ending, the agreement, the two scheduled payments, and the score 89.5500.

Collected cash in that result is 7,000.0000. Committed recovery is 30,000.0000.

## 9. When something fails

| What you see | What it usually means |
|---|---|
| `No module named pytest` or `No module named uvicorn` | The virtual environment is not active, or `pip install -r requirements-lock.txt` did not finish. Use `.\.venv\Scripts\python.exe`, not a different `python`. |
| `Authentication is not configured` or HTTP 503 | `.env.local` is missing `SUPABASE_URL` or the publishable key. |
| HTTP 401 in Swagger | The bearer token is missing or expired. Sign in again and copy a new access token. |
| HTTP 403 `not assigned to an active competition team` | The user has no row in `team_members` for an active team. |
| Empty borrower inbox | The seed ran before this team existed, or the team is not active. Assign the borrower with the admin route. |
| `relation "round3_borrowers" does not exist` | `--apply` has not been run, or it failed before the borrower migration. |
| HTTP 409 on greeting, question, or offer | The limit worked: one greeting, three questions, one offer, or a closed file. |
| HTTP 422 on an offer | The total, the immediate cash, the instalments, or the date failed a server check. Read the message. |
| Frontend cannot reach the API | The API is not on port 8000, or the frontend API base URL points somewhere else. |
| Port 3000 is already in use | Next.js prints the port it chose. Open that address. |
| Score never appears | The file is still open. The score is stored when the borrower accepts or rejects. |

Do not reset the Supabase database to fix one failed statement. The migration runner records applied files. Add a new migration for a correction.
