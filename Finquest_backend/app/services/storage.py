import csv
from functools import lru_cache
import hashlib
import io
import json
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from fastapi import HTTPException, UploadFile
from supabase import Client, create_client

from app.core.config import Settings

MAX_SUBMISSION_BYTES = 10 * 1024 * 1024
ALLOWED_FILES = {
    ".py": {"text/x-python", "text/plain", "application/octet-stream"},
    ".ipynb": {"application/json", "application/x-ipynb+json", "application/octet-stream"},
    ".csv": {"text/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream", "application/csv", "text/x-csv", "text/comma-separated-values"},
    ".pdf": {"application/pdf", "application/octet-stream"},
}


@lru_cache(maxsize=4)
def _client(url: str, key: str) -> Client:
    return create_client(url, key)


def storage_client(settings: Settings) -> Client:
    if not settings.supabase_url or not settings.supabase_service_role_key:
        raise HTTPException(503, "Private file storage is not configured.")
    return _client(str(settings.supabase_url).rstrip("/"), settings.supabase_service_role_key.get_secret_value())


def preview_csv(settings: Settings, path: str, *, offset: int, limit: int) -> tuple[list[str], list[dict[str, str | None]]]:
    try:
        payload = storage_client(settings).storage.from_("finquest-datasets").download(path)
        if not isinstance(payload, bytes):
            payload = bytes(payload)
        stream = io.StringIO(payload.decode("utf-8-sig"), newline="")
        reader = csv.DictReader(stream)
        columns = reader.fieldnames or []
        rows = []
        for index, row in enumerate(reader):
            if index < offset:
                continue
            if len(rows) >= limit:
                break
            rows.append(dict(row))
        return columns, rows
    except UnicodeDecodeError as exc:
        raise HTTPException(422, "The dataset is not valid UTF-8 CSV data.") from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, "The dataset file is temporarily unavailable.") from exc


def signed_download(settings: Settings, path: str) -> str:
    try:
        response: Any = storage_client(settings).storage.from_("finquest-datasets").create_signed_url(
            path, 60, {"download": True}
        )
        url = response.get("signedURL") or response.get("signedUrl") or response.get("signed_url")
        if not url:
            raise ValueError("Missing signed URL")
        return url
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, "A secure download link could not be created.") from exc


def signed_treasury_document(settings: Settings, path: str) -> str:
    """Sign one server-authorized private treasury document for 60 seconds."""
    try:
        response: Any = storage_client(settings).storage.from_("finquest-treasury-records").create_signed_url(
            path, 60, {"download": True}
        )
        url = response.get("signedURL") or response.get("signedUrl") or response.get("signed_url")
        if not url:
            raise ValueError("Missing signed URL")
        return url
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, "The treasury record is temporarily unavailable.") from exc


def signed_submission_file(settings: Settings, path: str) -> str:
    """Sign one authoritative participant submission file for 3600 seconds."""
    try:
        response: Any = storage_client(settings).storage.from_("finquest-submissions").create_signed_url(
            path, 3600, {"download": True}
        )
        url = response.get("signedURL") or response.get("signedUrl") or response.get("signed_url")
        if not url:
            raise ValueError("Missing signed URL")
        return url
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, "A secure download link could not be created.") from exc


async def validate_upload(file: UploadFile) -> tuple[str, str, bytes, str]:
    filename = Path(file.filename or "").name.strip()
    suffix = Path(filename).suffix.lower()
    media_type = (file.content_type or "application/octet-stream").lower()
    if not filename or len(filename) > 180 or suffix not in ALLOWED_FILES or media_type not in ALLOWED_FILES[suffix]:
        raise HTTPException(415, "Use a Python, Jupyter notebook, CSV, or PDF file.")
    content = await file.read(MAX_SUBMISSION_BYTES + 1)
    if not content or len(content) > MAX_SUBMISSION_BYTES:
        raise HTTPException(413, "Evidence files must be between 1 byte and 10 MB.")
    if suffix == ".pdf" and not content.startswith(b"%PDF-"):
        raise HTTPException(422, "The uploaded file is not a valid PDF.")
    if suffix == ".ipynb":
        try:
            notebook = json.loads(content)
            if not isinstance(notebook.get("cells"), list) or not notebook.get("nbformat"):
                raise ValueError
        except (UnicodeDecodeError, json.JSONDecodeError, AttributeError, ValueError) as exc:
            raise HTTPException(422, "The uploaded file is not a valid Jupyter notebook.") from exc
    if suffix in {".py", ".csv"}:
        try:
            content.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise HTTPException(422, "Text evidence files must use UTF-8 encoding.") from exc
    return filename, media_type, content, hashlib.sha256(content).hexdigest()


def upload_submission_file(settings: Settings, *, team_id: UUID, challenge_id: UUID,
                           filename: str, media_type: str, content: bytes) -> str:
    suffix = Path(filename).suffix.lower()
    path = f"{team_id}/{challenge_id}/{uuid4()}{suffix}"
    try:
        storage_client(settings).storage.from_("finquest-submissions").upload(
            path, content, {"content-type": media_type, "upsert": "false"}
        )
        return path
    except Exception as exc:
        raise HTTPException(502, "The evidence file could not be stored.") from exc


def remove_submission_file(settings: Settings, path: str) -> None:
    try:
        storage_client(settings).storage.from_("finquest-submissions").remove([path])
    except Exception:
        pass
