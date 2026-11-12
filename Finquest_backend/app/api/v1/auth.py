import psycopg
from fastapi import APIRouter, Depends, HTTPException

from app.core.database import get_database
from app.core.security import AuthenticatedUser, get_current_user
from app.schemas.auth import AccountAuthority


router = APIRouter(prefix="/auth", tags=["authentication"])


@router.get("/authority", response_model=AccountAuthority)
def account_authority(
    user: AuthenticatedUser = Depends(get_current_user),
    connection: psycopg.Connection = Depends(get_database),
) -> AccountAuthority:
    """Resolve an authenticated identity without treating an error as a role.

    Organizer authority takes precedence if an identity has both mappings. A
    participant mapping is valid only while its team is active.
    """
    row = connection.execute(
        """select
             (select role::text from private.organizer_roles where user_id=%s) admin_role,
             exists(
               select 1 from public.team_members tm
               join public.teams t on t.id=tm.team_id
               where tm.user_id=%s and t.status='active'
             ) participant""",
        (user.id, user.id),
    ).fetchone()
    if row and row["admin_role"]:
        return AccountAuthority(
            account_type="admin", destination="/admin", admin_role=row["admin_role"]
        )
    if row and row["participant"]:
        return AccountAuthority(account_type="participant", destination="/welcome")
    raise HTTPException(403, "This account has no active FinQuest authority.")

