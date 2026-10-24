"""Create one confirmed development participant and assign an existing team."""
import argparse
from getpass import getpass
import sys
from uuid import UUID

import psycopg

from app.core.config import Settings
from app.services.storage import storage_client
from scripts.migrate import connection_options


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True)
    parser.add_argument("--display-name", required=True)
    parser.add_argument("--team-id", type=UUID, default=UUID("10000000-0000-0000-0000-000000000001"))
    args = parser.parse_args()
    password = getpass("Participant password (not echoed): ")
    if len(password) < 8:
        print("Use a password with at least 8 characters.", file=sys.stderr)
        return 1

    settings = Settings()
    client = storage_client(settings)
    created_user_id = None
    try:
        created = client.auth.admin.create_user({
            "email": args.email,
            "password": password,
            "email_confirm": True,
            "user_metadata": {"display_name": args.display_name},
        })
        if not created.user:
            raise RuntimeError("Auth did not return a user")
        created_user_id = created.user.id
        with psycopg.connect(**connection_options(settings)) as conn:
            team = conn.execute("select id from public.teams where id=%s", (args.team_id,)).fetchone()
            if not team:
                raise RuntimeError("Team does not exist")
            conn.execute(
                "insert into public.profiles(user_id,display_name) values(%s,%s) "
                "on conflict(user_id) do update set display_name=excluded.display_name, updated_at=now()",
                (created_user_id, args.display_name),
            )
            conn.execute(
                "insert into public.team_members(team_id,user_id) values(%s,%s) "
                "on conflict(user_id) do update set team_id=excluded.team_id",
                (args.team_id, created_user_id),
            )
    except Exception:
        if created_user_id:
            try:
                client.auth.admin.delete_user(created_user_id)
            except Exception:
                pass
        print("Participant provisioning failed; no credentials or database details are shown.", file=sys.stderr)
        return 1
    print(f"Participant created and assigned to team {args.team_id}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
