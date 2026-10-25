"""Real isolation probes. They skip unless the pinned Docker image is already available."""
import time

import pytest

from app.core.config import Settings
from app.execution.sandbox import DockerSandbox, SandboxUnavailable


@pytest.fixture(scope="module")
def sandbox():
    instance = DockerSandbox(Settings(_env_file=None, app_env="test"))
    try:
        instance.assert_available()
    except SandboxUnavailable as exc:
        pytest.skip(f"real sandbox unavailable: {exc}")
    return instance


def run_code(sandbox, tmp_path, source, *, cancel_requested=lambda: False):
    code, datasets, outputs = (tmp_path / name for name in ("code", "datasets", "outputs"))
    for directory in (code, datasets, outputs):
        directory.mkdir()
    outputs.chmod(0o777)
    (code / "main.py").write_text(source, encoding="utf-8")
    return sandbox.run(
        tmp_path.name.replace("_", "-")[-36:], code, datasets, outputs,
        cancel_requested=cancel_requested, heartbeat=lambda: None,
    )


def test_real_runtime_imports_data_libraries_and_hides_secrets(sandbox, tmp_path):
    result = run_code(sandbox, tmp_path, """
import os, numpy as np, pandas as pd
assert os.getenv('DATABASE_URL') is None
assert not os.path.exists('/app')
print(pd.DataFrame({'gold': np.array([1, 2])}).gold.sum())
""")
    assert result.status == "succeeded" and result.stdout.strip() == "3"


def test_real_dataset_mount_is_read_only_and_other_files_are_absent(sandbox, tmp_path):
    code, datasets, outputs = (tmp_path / name for name in ("code", "datasets", "outputs"))
    for directory in (code, datasets, outputs): directory.mkdir()
    outputs.chmod(0o777)
    (datasets / "dataset_1.csv").write_text("gold\n7\n", encoding="utf-8")
    (code / "main.py").write_text("""
from pathlib import Path
import pandas as pd
print(pd.read_csv('/datasets/dataset_1.csv').gold.sum())
assert not Path('/datasets/other_team.csv').exists()
try:
    Path('/datasets/dataset_1.csv').write_text('changed')
except OSError:
    print('readonly')
""", encoding="utf-8")
    result = sandbox.run(tmp_path.name[-36:], code, datasets, outputs, cancel_requested=lambda: False, heartbeat=lambda: None)
    assert result.status == "succeeded" and "7" in result.stdout and "readonly" in result.stdout


def test_real_network_is_blocked(sandbox, tmp_path):
    result = run_code(sandbox, tmp_path, """
import socket
socket.setdefaulttimeout(1)
try:
    socket.create_connection(('1.1.1.1', 53))
    print('network-open')
except OSError:
    print('network-blocked')
""")
    assert result.status == "succeeded" and result.stdout.strip() == "network-blocked"


def test_real_timeout_output_limit_and_cancellation(sandbox, tmp_path_factory):
    timeout_settings = Settings(_env_file=None, app_env="test", execution_wall_seconds=1, execution_max_output_bytes=4096)
    limited = DockerSandbox(timeout_settings)
    limited.assert_available()
    timeout = run_code(limited, tmp_path_factory.mktemp("timeout"), "while True: pass")
    assert timeout.status == "timed_out"
    flood = run_code(limited, tmp_path_factory.mktemp("flood"), "print('x' * 20000)")
    assert flood.output_truncated is True
    started = time.monotonic()
    cancelled = run_code(
        limited, tmp_path_factory.mktemp("cancel"), "while True: pass",
        cancel_requested=lambda: time.monotonic() - started > 0.5,
    )
    assert cancelled.status == "cancelled"
