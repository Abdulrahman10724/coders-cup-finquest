from datetime import datetime, timedelta, timezone
from io import BytesIO
import asyncio

import pytest
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

from app.repositories.competition import _round_state
from app.services.storage import validate_upload


def upload(name: str, content_type: str, payload: bytes) -> UploadFile:
    return UploadFile(BytesIO(payload), filename=name, headers=Headers({"content-type": content_type}))


def test_submission_upload_validation_accepts_notebook_and_rejects_disguised_pdf():
    name, media_type, payload, digest = asyncio.run(validate_upload(
        upload("analysis.ipynb", "application/json", b'{"cells":[],"nbformat":4}')
    ))
    assert (name, media_type, payload) == ("analysis.ipynb", "application/json", b'{"cells":[],"nbformat":4}')
    assert len(digest) == 64
    with pytest.raises(HTTPException, match="valid PDF") as error:
        asyncio.run(validate_upload(upload("report.pdf", "application/pdf", b"not a pdf")))
    assert error.value.status_code == 422


def test_round_state_is_derived_from_authoritative_status_and_timing():
    now = datetime.now(timezone.utc)
    assert _round_state({"status": "open", "starts_at": now - timedelta(minutes=1), "ends_at": now + timedelta(minutes=1)}) == "active"
    assert _round_state({"status": "locked", "starts_at": now + timedelta(minutes=1), "ends_at": None}) == "upcoming"
    assert _round_state({"status": "closed", "starts_at": None, "ends_at": None}) == "closed"
    assert _round_state({"status": "open", "starts_at": None, "ends_at": None}, completed=True) == "completed"
