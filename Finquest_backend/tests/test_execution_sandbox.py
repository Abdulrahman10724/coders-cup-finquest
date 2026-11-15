from io import BytesIO
from pathlib import Path
import subprocess

import pytest

from app.core.config import Settings
from app.execution.sandbox import DockerSandbox, SandboxUnavailable, _BoundedOutput, _startup_diagnostic


def settings(**kwargs):
    return Settings(_env_file=None, app_env="test", sandbox_docker_binary=str(Path("C:/missing/docker.exe")), **kwargs)


def test_sandbox_command_enforces_container_security_controls(tmp_path):
    sandbox = DockerSandbox(settings())
    paths = [tmp_path / name for name in ("code", "datasets", "outputs")]
    for path in paths: path.mkdir()
    command = sandbox._command("00000000-0000-0000-0000-000000000001", *paths)
    joined = " ".join(command)
    for required in [
        "--network none", "--read-only", "--cap-drop ALL", "no-new-privileges",
        "--pids-limit 32", "--memory 512m", "--memory-swap 512m", "--cpus 1.0",
        "--user 65532:65532", "--ipc none", "target=/workspace,readonly",
        "target=/datasets,readonly", "/outputs:rw,noexec,nosuid,nodev,size=10485760",
    ]:
        assert required in joined
    assert "--privileged" not in command
    assert "DATABASE_URL" not in joined and "SUPABASE" not in joined


def test_missing_container_runtime_fails_closed_without_host_execution():
    with pytest.raises(SandboxUnavailable, match="unavailable|not installed"):
        DockerSandbox(settings()).assert_available()


def test_combined_output_is_bounded_continuously():
    output = _BoundedOutput(10)
    output.consume("stdout", BytesIO(b"12345678"))
    output.consume("stderr", BytesIO(b"abcdefgh"))
    assert len(output.text("stdout").encode() + output.text("stderr").encode()) == 10
    assert output.truncated is True


def test_terminal_escape_sequences_and_control_bytes_are_removed():
    output = _BoundedOutput(100)
    output.consume("stdout", BytesIO(b"safe\x1b[31mred\x1b[0m\x00text\n"))
    assert output.text("stdout") == "saferedtext\n"


def test_startup_diagnostic_classifies_without_returning_host_details():
    assert _startup_diagnostic("invalid mount config for type bind: source path C:\\secret", 125) == "docker_mount_configuration"
    assert _startup_diagnostic("permission denied while trying to connect", 125) == "docker_permission_denied"
    assert _startup_diagnostic("unexpected docker failure", 125) == "docker_exit_125"


def test_docker_control_timeout_identifies_the_safe_operation(monkeypatch):
    sandbox = DockerSandbox(settings())

    def timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired(cmd=args[0], timeout=kwargs["timeout"])

    monkeypatch.setattr("app.execution.sandbox.subprocess.run", timeout)
    with pytest.raises(SandboxUnavailable, match="container inspect.*timed out"):
        sandbox._docker("container", "inspect", "finquest-exec-test")
