from typing import Literal

from pydantic import BaseModel


class AccountAuthority(BaseModel):
    account_type: Literal["admin", "participant"]
    destination: Literal["/admin", "/welcome"]
    admin_role: str | None = None

