"""Set team passwords through the admin API so the admin panel shows them.

    python scripts/set_team_passwords.py --api https://YOUR-APP.vercel.app/api/v1

Default: the SQL load-test teams (login IDs test-team-1..test-team-60) get the password
test1234, which is the password they already log in with (team1@test.com ...).

Why: the admin panel shows a team's password from an encrypted copy that only the API
can write (the key is derived from the server secret), so teams created with SQL show
no password. This calls the panel's own "reset credentials" action for each team: it
sets the login password and stores the encrypted copy. Safe to re-run.

Other teams, e.g. real teams team1..team60 with teamN@2026:
    --login "team{n}" --password "team{n}@2026"

Needs SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and ADMIN_EMAIL (env or .env.local) and
asks for the admin password, like create_competition_teams.py.
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys
import time
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent))
from create_competition_teams import env, load_env_files, request, sign_in  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--api", required=True, help="API base, e.g. https://YOUR-APP.vercel.app/api/v1")
    parser.add_argument("--first", type=int, default=1)
    parser.add_argument("--last", type=int, default=60)
    parser.add_argument("--login", default="test-team-{n}", help="Login ID pattern ({n} = team number).")
    parser.add_argument("--password", default="test1234", help="Password or pattern ({n} = team number).")
    parser.add_argument("--dry-run", action="store_true")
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
        teams: dict[str, str] = {}
        offset = 0
        while True:
            response = request(client, "GET", f"{api}/admin/teams", params={"limit": 500, "offset": offset})
            if response.status_code != 200:
                sys.exit(f"Could not list teams ({response.status_code}): {response.text[:300]}")
            page = response.json()
            for team in page:
                if team.get("login_id"):
                    teams[str(team["login_id"]).lower()] = team["id"]
            if len(page) < 500:
                break
            offset += 500

        done, missing, failed = 0, [], []
        for number in range(args.first, args.last + 1):
            login_id = args.login.format(n=number).lower()
            password = args.password.format(n=number)
            team_id = teams.get(login_id)
            if not team_id:
                missing.append(login_id)
                continue
            if args.dry_run:
                print(f"would set {login_id:14} -> {password}")
                continue
            response = request(client, "POST", f"{api}/admin/teams/{team_id}/credentials/reset", json={"password": password})
            if response.status_code == 200:
                done += 1
                print(f"set      {login_id:14} -> {password}")
            else:
                failed.append(login_id)
                print(f"FAILED   {login_id:14} {response.status_code}: {response.text[:200]}")
            time.sleep(0.3)

    print(f"\nPasswords set: {done}, not found: {len(missing)}, failed: {len(failed)}.")
    if missing:
        print("  not found: " + ", ".join(missing[:10]) + (" …" if len(missing) > 10 else ""))
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
