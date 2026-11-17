import hashlib
from pathlib import Path
from typing import Callable
from urllib.request import Request, urlopen

from app.core.config import Settings
from app.services.storage import storage_client


class DatasetPreparationError(RuntimeError):
    pass


def _signed_dataset_url(settings: Settings, storage_path: str) -> str:
    try:
        response = storage_client(settings).storage.from_("finquest-datasets").create_signed_url(storage_path, 120)
        url = response.get("signedURL") or response.get("signedUrl") or response.get("signed_url")
        if not url:
            raise ValueError("missing signed URL")
        return url
    except Exception as exc:
        raise DatasetPreparationError("The authorized dataset could not be prepared.") from exc


def stage_dataset(
    settings: Settings, dataset: dict, destination_dir: Path,
    *, progress: Callable[[], None] | None = None,
) -> Path:
    alias = dataset["alias"]
    if Path(alias).name != alias or not alias.startswith("dataset_"):
        raise DatasetPreparationError("The trusted dataset alias is invalid.")
    destination = destination_dir / alias
    expected_size = dataset.get("expected_size_bytes")
    maximum = min(expected_size or 100 * 1024 * 1024, 100 * 1024 * 1024)
    digest = hashlib.sha256()
    written = 0
    try:
        request = Request(_signed_dataset_url(settings, dataset["storage_path"]), headers={"User-Agent": "finquest-worker/1"})
        with urlopen(request, timeout=30) as response, destination.open("xb") as target:
            while chunk := response.read(1024 * 1024):
                if progress:
                    progress()
                written += len(chunk)
                if written > maximum:
                    raise DatasetPreparationError("The dataset exceeds its authorized size.")
                digest.update(chunk)
                target.write(chunk)
    except DatasetPreparationError:
        destination.unlink(missing_ok=True)
        raise
    except Exception as exc:
        destination.unlink(missing_ok=True)
        raise DatasetPreparationError("The authorized dataset could not be downloaded.") from exc
    if expected_size is not None and written != expected_size:
        destination.unlink(missing_ok=True)
        raise DatasetPreparationError("The dataset size did not match its immutable metadata.")
    expected_digest = dataset.get("expected_sha256")
    if expected_digest and digest.hexdigest() != expected_digest:
        destination.unlink(missing_ok=True)
        raise DatasetPreparationError("The dataset checksum did not match its immutable metadata.")
    destination.chmod(0o444)
    return destination
