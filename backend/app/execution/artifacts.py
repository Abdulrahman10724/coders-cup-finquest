import hashlib
from pathlib import Path
import re
from uuid import UUID

from app.core.config import Settings
from app.services.storage import storage_client


ALLOWED_ARTIFACTS = {".csv": "text/csv", ".json": "application/json", ".txt": "text/plain"}


class ArtifactPolicyError(RuntimeError):
    pass


def collect_and_upload_artifacts(
    settings: Settings, *, execution_id: UUID, team_id: UUID, output_dir: Path,
) -> list[dict]:
    entries = list(output_dir.iterdir())
    if len(entries) > settings.execution_max_artifacts:
        raise ArtifactPolicyError(f"Generated artifacts exceed the {settings.execution_max_artifacts}-file limit.")
    if not entries:
        return []
    planned: list[dict] = []
    total = 0
    for entry in sorted(entries, key=lambda item: item.name):
        if entry.is_symlink() or not entry.is_file() or entry.name != Path(entry.name).name:
            raise ArtifactPolicyError("Generated artifacts must be regular files in /outputs.")
        media_type = ALLOWED_ARTIFACTS.get(entry.suffix.lower())
        if not media_type or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", entry.name):
            raise ArtifactPolicyError("Generated artifacts must be CSV, JSON, or plain-text files with safe names.")
        size = entry.stat().st_size
        total += size
        if size < 1 or total > settings.execution_max_artifact_bytes:
            raise ArtifactPolicyError("Generated artifacts exceed the total size limit.")
        content = entry.read_bytes()
        planned.append({"filename": entry.name, "media_type": media_type, "size_bytes": size,
                        "sha256": hashlib.sha256(content).hexdigest(), "content": content})
    artifacts: list[dict] = []
    uploaded: list[str] = []
    bucket = storage_client(settings).storage.from_("finquest-execution-artifacts")
    try:
        for item in planned:
            path = f"{team_id}/{execution_id}/{item['filename']}"
            bucket.upload(path, item["content"], {"content-type": item["media_type"], "upsert": "false"})
            uploaded.append(path)
            artifacts.append({
                "filename": item["filename"], "storage_path": path, "media_type": item["media_type"],
                "size_bytes": item["size_bytes"], "sha256": item["sha256"],
            })
        return artifacts
    except ArtifactPolicyError:
        if uploaded:
            try:
                bucket.remove(uploaded)
            except Exception:
                pass
        raise
    except Exception as exc:
        if uploaded:
            try:
                bucket.remove(uploaded)
            except Exception:
                pass
        raise RuntimeError("Generated artifacts could not be stored privately.") from exc


def remove_uploaded_artifacts(settings: Settings, artifacts: list[dict]) -> None:
    paths = [item["storage_path"] for item in artifacts]
    if not paths:
        return
    try:
        storage_client(settings).storage.from_("finquest-execution-artifacts").remove(paths)
    except Exception:
        pass


def signed_artifact_download(settings: Settings, storage_path: str) -> str:
    """Create a short-lived private download URL after repository authorization."""
    try:
        response = storage_client(settings).storage.from_("finquest-execution-artifacts").create_signed_url(
            storage_path, 60, {"download": True},
        )
        url = response.get("signedURL") or response.get("signedUrl") or response.get("signed_url")
        if not url:
            raise ValueError("Missing signed URL")
        return url
    except Exception as exc:
        raise RuntimeError("A secure artifact download link could not be created.") from exc
