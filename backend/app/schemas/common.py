from typing import Literal
from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: Literal["finquest-api"] = "finquest-api"
    api_version: Literal["v1"] = "v1"
    scope: Literal["process-only"] = "process-only"


class ErrorDetail(BaseModel):
    code: str
    message: str
    request_id: str


class ErrorResponse(BaseModel):
    error: ErrorDetail
