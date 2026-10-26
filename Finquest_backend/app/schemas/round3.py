from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, model_validator

ActionKind = Literal["pay_withdrawal", "recover_loan", "sell_asset", "emergency_financing", "security_commitment"]

class CrisisAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: ActionKind
    amount: Decimal | None = Field(default=None, gt=0, max_digits=20, decimal_places=4)
    borrower_id: UUID | None = None
    asset_key: str | None = Field(default=None, max_length=100)
    @model_validator(mode="after")
    def shape(self):
        if self.kind == "recover_loan" and (self.amount is None or self.borrower_id is None): raise ValueError("recover_loan requires amount and borrower_id")
        if self.kind == "sell_asset" and not self.asset_key: raise ValueError("sell_asset requires asset_key")
        if self.kind != "sell_asset" and self.amount is None: raise ValueError("This action requires amount")
        return self

class CrisisPreview(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scenario_id: UUID
    expected_revision: int = Field(ge=1)
    actions: list[CrisisAction] = Field(min_length=1, max_length=20)

class CrisisCommit(CrisisPreview):
    idempotency_key: UUID

class CrisisStateResponse(BaseModel):
    session_id: UUID
    scenario_id: UUID
    state_revision: int
    current_chapter_key: str
    current_turn: int
    turn_status: str
    source_contract_id: UUID
    source_round2_content_version_id: UUID
    source_round2_ruleset_version: str
    round3_ruleset_version: str
    state: dict
    available_liquidity: Decimal
    public_scenario: dict

class CrisisReceiptResponse(BaseModel):
    receipt_id: UUID
    state: CrisisStateResponse
    idempotent_replay: bool = False
