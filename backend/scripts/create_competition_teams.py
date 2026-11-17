"""Create competition teams team1..team60 through the admin API (same path as the admin panel).

    python scripts/create_competition_teams.py --api https://YOUR-APP.vercel.app/api/v1

* Login ID ``teamN``, team name ``Team N``, password ``teamN@2026``.
* Teams whose login ID already exists are skipped, so the script is safe to re-run.
  Existing teams (your current 5-6) are never touched.
* Uses POST /admin/teams, so each team gets its Supabase login, its team row and its
  stored password exactly as when an admin creates it by hand: they show up in the
  admin panel with their credentials.
* --verify then signs in as every team to prove the login works.

Needs, from the environment or .env.local (repo root or backend/):
  SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (or the NEXT_PUBLIC_ versions)
  ADMIN_EMAIL     an admin account (super_admin or organizer)
The admin password is asked for interactively (or ADMIN_PASSWORD).
"""
from __future__ import annotations

import argparse
import csv
import getpass
import os
import sys
import time
from pathlib import Path

import httpx

TEAM_EMAIL_DOMAIN = "teams.finquest.invalid"


def load_env_files() -> None:
    here = Path(__file__).resolve()
    for candidate in (here.parents[2] / ".env.local", here.parents[1] / ".env.local",
                      here.parents[1] / ".env", Path.cwd() / ".env.local", Path.cwd() / ".env"):
        if not candidate.is_file():
            continue
        for raw in candidate.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def env(*names: str) -> str:
    for name in names:
        value = os.environ.get(name, "").strip()
        if value:
            return value
    sys.exit(f"Missing {' or '.join(names)} (set it or put it in .env.local).")


def sign_in(supabase_url: str, key: str, email: str, password: str) -> str | None:
    response = httpx.post(
        f"{supabase_url.rstrip('/')}/auth/v1/token?grant_type=password",
        headers={"apikey": key, "Content-Type": "application/json"},
        json={"email": email, "password": password},
        timeout=30,
    )
    if response.status_code != 200:
        return None
    return response.json().get("access_token")


def request(client: httpx.Client, method: str, url: str, **kwargs) -> httpx.Response:
    """Retries rate limits, gateway errors and serverless cold starts."""
    for attempt in range(5):
        try:
            response = client.request(method, url, **kwargs)
        except httpx.TransportError:
            if attempt == 4:
                raise
            time.sleep(2 * (attempt + 1))
            continue
        if response.status_code in {429, 502, 503, 504} and attempt < 4:
            time.sleep(2 * (attempt + 1))
            continue
        return response
    return response


def existing_teams(client: httpx.Client, api: str) -> tuple[set[str], set[str]]:
    login_ids: set[str] = set()
    names: set[str] = set()
    offset = 0
    while True:
        response = request(client, "GET", f"{api}/admin/teams", params={"limit": 500, "offset": offset})
        if response.status_code != 200:
            sys.exit(f"Could not list teams ({response.status_code}): {response.text[:300]}")
        page = response.json()
        for team in page:
            if team.get("login_id"):
                login_ids.add(str(team["login_id"]).lower())
            names.add(str(team.get("name", "")).strip().lower())
        if len(page) < 500:
            return login_ids, names
        offset += 500


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--api", required=True, help="API base, e.g. https://YOUR-APP.vercel.app/api/v1")
    parser.add_argument("--first", type=int, default=1)
    parser.add_argument("--last", type=int, default=60)
    parser.add_argument("--dry-run", action="store_true", help="Only show what would be created.")
    parser.add_argument("--verify", action="store_true", help="Sign in as every team afterwards.")
    parser.add_argument("--csv", default="team_credentials.csv", help="Where to write the credentials list.")
    args = parser.parse_args()

    load_env_files()
    api = args.api.rstrip("/")
    supabase_url = env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL")
    key = env("SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
    admin_email = env("ADMIN_EMAIL")
    admin_password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass(f"Password for {admin_email}: ")

    token = sign_in(supabase_url, key, admin_email, admin_password)
    if not token:
        sys.exit("Admin sign-in failed: check ADMIN_EMAIL and the password.")

    with httpx.Client(headers={"Authorization": f"Bearer {token}"}, timeout=60) as client:
        login_ids, names = existing_teams(client, api)
        print(f"Admin panel already has {len(login_ids)} team login(s); they are left untouched.")

        created, skipped, failed = [], [], []
        for number in range(args.first, args.last + 1):
            login_id, name, password = f"team{number}", f"Team {number}", f"team{number}@2026"
            if login_id in login_ids:
                skipped.append((login_id, "login ID already exists"))
                continue
            if name.lower() in names:
                skipped.append((login_id, f"a team named '{name}' already exists"))
                continue
            if args.dry_run:
                print(f"would create {login_id:8} '{name}'  password {password}")
                continue
            response = request(client, "POST", f"{api}/admin/teams", json={
                "name": name,
                "login_id": login_id,
                "password": password,
                "members": [{"display_name": f"{name} Captain", "designation": "captain"}],
            })
            if response.status_code == 201:
                created.append((login_id, name, password))
                print(f"created  {login_id:8} '{name}'")
            elif response.status_code == 409:
                skipped.append((login_id, "already exists"))
            else:
                failed.append((login_id, f"{response.status_code}: {response.text[:200]}"))
                print(f"FAILED   {login_id:8} {response.status_code}: {response.text[:200]}")
            time.sleep(0.3)  # gentle on Supabase's auth admin API

    print(f"\nCreated {len(created)}, skipped {len(skipped)}, failed {len(failed)}.")
    for login_id, reason in skipped:
        print(f"  skipped {login_id}: {reason}")

    if created:
        with open(args.csv, "w", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle)
            writer.writerow(["login_id", "team_name", "password"])
            writer.writerows(created)
        print(f"Credentials for the new teams written to {args.csv} (keep it private).")

    if args.verify and not args.dry_run:
        print("\nChecking that every team can log in…")
        bad = []
        for number in range(args.first, args.last + 1):
            login_id = f"team{number}"
            if not sign_in(supabase_url, key, f"{login_id}@{TEAM_EMAIL_DOMAIN}", f"{login_id}@2026"):
                bad.append(login_id)
            time.sleep(0.2)
        if bad:
            print(f"Login FAILED for: {', '.join(bad)} (an existing team may use a different password).")
        else:
            print(f"All {args.last - args.first + 1} teams log in with teamN / teamN@2026.")

    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
