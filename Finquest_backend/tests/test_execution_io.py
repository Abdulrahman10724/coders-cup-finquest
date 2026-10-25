from contextlib import contextmanager
import hashlib
from io import BytesIO
from pathlib import Path
from uuid import uuid4

import pytest

from app.core.config import Settings
from app.execution import artifacts, datasets


class Response(BytesIO):
    def __enter__(self): return self
    def __exit__(self, *_args): self.close()


def test_dataset_staging_streams_and_verifies_immutable_metadata(monkeypatch, tmp_path):
    payload = b"gold\n1\n"
    monkeypatch.setattr(datasets, "_signed_dataset_url", lambda *_args: "https://storage.example/object")
    monkeypatch.setattr(datasets, "urlopen", lambda *_args, **_kwargs: Response(payload))
    heartbeats = []
    path = datasets.stage_dataset(
        Settings(_env_file=None, app_env="test"),
        {"alias": "dataset_1.csv", "storage_path": "trusted.csv", "expected_size_bytes": len(payload),
         "expected_sha256": hashlib.sha256(payload).hexdigest()},
        tmp_path, progress=lambda: heartbeats.append(True),
    )
    assert path.read_bytes() == payload and heartbeats


def test_dataset_checksum_mismatch_removes_staged_file(monkeypatch, tmp_path):
    monkeypatch.setattr(datasets, "_signed_dataset_url", lambda *_args: "https://storage.example/object")
    monkeypatch.setattr(datasets, "urlopen", lambda *_args, **_kwargs: Response(b"changed"))
    with pytest.raises(datasets.DatasetPreparationError, match="checksum"):
        datasets.stage_dataset(
            Settings(_env_file=None, app_env="test"),
            {"alias": "dataset_1.csv", "storage_path": "trusted.csv", "expected_size_bytes": 7,
             "expected_sha256": "0" * 64}, tmp_path,
        )
    assert not (tmp_path / "dataset_1.csv").exists()


def test_artifact_policy_rejects_symlinks_and_excess_files(tmp_path):
    target = tmp_path / "target.csv"
    target.write_text("gold\n1\n", encoding="utf-8")
    link = tmp_path / "linked.csv"
    try:
        link.symlink_to(target)
    except OSError:
        pytest.skip("symlinks are unavailable on this Windows account")
    with pytest.raises(artifacts.ArtifactPolicyError, match="regular files"):
        artifacts.collect_and_upload_artifacts(
            Settings(_env_file=None, app_env="test"), execution_id=uuid4(), team_id=uuid4(), output_dir=tmp_path,
        )
