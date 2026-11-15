from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field, model_validator

ActionKind = Literal["pay_withdrawal", "recover_loan", "sell_asset", "emergency_financing", "security_commitment", "route_gold", "pay_obligation", "draw_financing", "recover_debt", "deploy_defense"]

class CrisisAction(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action_id: UUID | None = None
    kind: ActionKind
    amount: Decimal | None = Field(default=None, gt=0, max_digits=20, decimal_places=4)
    borrower_id: UUID | None = None
    asset_key: str | None = Field(default=None, max_length=100)
    source_id: str | None = Field(default=None, max_length=100)
    target_id: str | None = Field(default=None, max_length=100)
    resource_id: str | None = Field(default=None, max_length=100)
    option_id: str | None = Field(default=None, max_length=100)
    depends_on: list[UUID] = Field(default_factory=list, max_length=20)
    @model_validator(mode="after")
    def shape(self):
        if self.kind == "recover_loan" and (self.amount is None or self.borrower_id is None): raise ValueError("recover_loan requires amount and borrower_id")
        if self.kind == "sell_asset" and not self.asset_key: raise ValueError("sell_asset requires asset_key")
        if self.kind in {"pay_withdrawal","recover_loan","emergency_financing","security_commitment","route_gold","pay_obligation","draw_financing"} and self.amount is None: raise ValueError("This action requires amount")
        if self.kind == "route_gold" and not all((self.source_id,self.target_id,self.resource_id)): raise ValueError("route_gold requires source_id, target_id and resource_id")
        if self.kind in {"pay_obligation","draw_financing","deploy_defense"} and not self.resource_id: raise ValueError("This station action requires resource_id")
        if self.kind == "pay_obligation" and not self.source_id: raise ValueError("pay_obligation requires source_id")
        if self.kind == "recover_debt" and (not self.borrower_id or not self.option_id): raise ValueError("recover_debt requires borrower_id and option_id")
        if self.kind == "deploy_defense" and not self.target_id: raise ValueError("deploy_defense requires target_id")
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

class CrisisTransition(BaseModel):
    model_config = ConfigDict(extra="forbid")
    scenario_id: UUID
    expected_revision: int = Field(ge=1)
    idempotency_key: UUID
