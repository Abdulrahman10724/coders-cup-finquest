from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class IgnoredPriceRequest(BaseModel):
    """Prices sent by a client are accepted and discarded. The server quotes the sale."""

    model_config = ConfigDict(extra="forbid")
    offered_price: Decimal | None = None
    book_value: Decimal | None = None


class SellAssetRequest(IgnoredPriceRequest):
    idempotency_key: UUID = Field()
