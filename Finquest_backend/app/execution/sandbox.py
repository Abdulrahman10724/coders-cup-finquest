from dataclasses import dataclass
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import threading
import time
from typing import Callable

from app.core.config import Settings
from app.execution.limits import ExecutionLimits


class SandboxUnavailable(RuntimeError):
    pass


class SandboxCleanupPending(RuntimeError):
    """The worker cannot prove that a named sandbox has stopped and been removed."""


@dataclass(frozen=True)
class SandboxResult:
    status: str
    error_category: str | None
    stdout: str
    stderr: str
    exit_code: int | None
    duration_ms: int
    output_truncated: bool
    resource_usage: dict
    infrastructure_diagnostic: str | None = None


def _startup_diagnostic(stderr: str, exit_code: int | None) -> str:
    """Return a bounded operator category without persisting Docker host details."""
    lowered = stderr.lower()
    categories = (
        (("mounts denied", "is not shared"), "docker_mount_permission"),
        (("invalid mount config",), "docker_mount_configuration"),
        (("unknown flag", "unknown option"), "docker_option_unsupported"),
        (("invalid argument",), "docker_invalid_option"),
        (("permission denied", "access is denied"), "docker_permission_denied"),
        (("no such image", "pull access denied"), "docker_image_missing"),
        (("cannot connect", "daemon is not running"), "docker_daemon_unavailable"),
    )
    for fragments, category in categories:
        if any(fragment in lowered for fragment in fragments):
            return category
    return f"docker_exit_{exit_code}" if exit_code is not None else "docker_process_failure"


class _BoundedOutput:
    def __init__(self, limit: int):
        self.limit = limit
        self.total = 0
        self.truncated = False
        self.parts: dict[str, list[bytes]] = {"stdout": [], "stderr": []}
        self.lock = threading.Lock()

    def consume(self, name: str, stream) -> None:
        while True:
            chunk = stream.read(4096)
            if not chunk:
                return
            with self.lock:
                remaining = max(0, self.limit - self.total)
                if remaining:
                    accepted = chunk[:remaining]
                    self.parts[name].append(accepted)
                    self.total += len(accepted)
                if len(chunk) > remaining:
                    self.truncated = True

    def text(self, name: str) -> str:
        value = b"".join(self.parts[name]).decode("utf-8", errors="replace")
        value = re.sub(r"\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07]*(?:\x07|\x1b\\))", "", value)
        return "".join(character for character in value if character in "\n\r\t" or ord(character) >= 32)


_DOCKER_AVAILABILITY_CACHE: dict[str, tuple[bool, str | None, float]] = {}


class DockerSandbox:
    """Hardened Docker boundary. It never falls back to host Python execution."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self.limits = ExecutionLimits.from_settings(settings)
        configured = settings.sandbox_docker_binary
        self.binary = shutil.which(configured) if not Path(configured).is_absolute() else configured

    @property
    def clean_environment(self) -> dict[str, str]:
        allowed: dict[str, str] = {"PATH": os.environ.get("PATH", "")}
        for key in (
            "DOCKER_HOST",
            "DOCKER_CONTEXT",
            "DOCKER_CONFIG",
            "DOCKER_TLS_VERIFY",
            "DOCKER_CERT_PATH",
            "HOME",
            "USERPROFILE",
            "LOCALAPPDATA",
            "APPDATA",
            "PROGRAMDATA",
            "XDG_RUNTIME_DIR",
            "TEMP",
            "TMP",
        ):
            val = os.environ.get(key)
            if val:
                allowed[key] = val
        if os.name == "nt":
            allowed["SystemRoot"] = os.environ.get("SystemRoot", r"C:\Windows")
        return allowed

    def assert_available(self) -> None:
        if not self.binary:
            raise SandboxUnavailable("Docker CLI is not installed or is not on PATH.")

        cache_key = f"{self.binary}:{self.settings.sandbox_image}"
        now = time.monotonic()
        if cache_key in _DOCKER_AVAILABILITY_CACHE:
            available, err_msg, cache_time = _DOCKER_AVAILABILITY_CACHE[cache_key]
            if now - cache_time < 60:
                if not available:
                    raise SandboxUnavailable(err_msg or "Docker is unavailable.")
                return

        try:
            probe = subprocess.run(
                [self.binary, "image", "inspect", self.settings.sandbox_image],
                stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                timeout=2, env=self.clean_environment, check=False,
            )
            if probe.returncode != 0:
                err_msg = f"Sandbox image {self.settings.sandbox_image!r} is unavailable."
                _DOCKER_AVAILABILITY_CACHE[cache_key] = (False, err_msg, now)
                raise SandboxUnavailable(err_msg)
            _DOCKER_AVAILABILITY_CACHE[cache_key] = (True, None, now)
        except (OSError, subprocess.TimeoutExpired) as exc:
            err_msg = "Docker CLI is unavailable or daemon cannot be reached."
            _DOCKER_AVAILABILITY_CACHE[cache_key] = (False, err_msg, now)
            raise SandboxUnavailable(err_msg) from exc

    def container_name(self, execution_id: str) -> str:
        return f"finquest-exec-{execution_id}"

    def _command(self, execution_id: str, code_dir: Path, datasets_dir: Path, outputs_dir: Path) -> list[str]:
        for path in (code_dir, datasets_dir, outputs_dir):
            if "," in str(path.resolve()):
                raise SandboxUnavailable("Sandbox staging paths may not contain commas.")
        memory = f"{self.limits.memory_mb}m"
        command = [
            str(self.binary), "run", "--name", self.container_name(execution_id),
            "--network", "none", "--read-only", "--cap-drop", "ALL",
            "--security-opt", "no-new-privileges", "--pids-limit", str(self.limits.pid_limit),
            "--memory", memory, "--memory-swap", memory, "--cpus", str(self.limits.cpu_cores),
            "--user", "65532:65532", "--workdir", "/workspace", "--ipc", "none",
            "--ulimit", "nofile=512:512", "--ulimit", "core=0:0", "--ulimit", f"nproc={self.limits.pid_limit}:{self.limits.pid_limit}",
            "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=67108864,mode=1777",
            "--mount", f"type=bind,source={code_dir.resolve()},target=/workspace,readonly",
            "--mount", f"type=bind,source={datasets_dir.resolve()},target=/datasets,readonly",
            "--tmpfs", f"/outputs:rw,noexec,nosuid,nodev,size={self.limits.artifact_bytes},mode=0770,uid=65532,gid=65532",
            "--mount", f"type=bind,source={outputs_dir.resolve()},target=/artifact_sink",
            "--env", "HOME=/tmp", "--env", "PYTHONHASHSEED=0", "--env", "MPLCONFIGDIR=/tmp/matplotlib",
            "--env", "OPENBLAS_NUM_THREADS=1", "--env", "OMP_NUM_THREADS=1",
            "--env", "MKL_NUM_THREADS=1", "--env", "NUMEXPR_NUM_THREADS=1",
            "--env", "FINQUEST_WORKDIR=/outputs", "--env", "FINQUEST_DATASETS_DIR=/datasets",
            "--env", "FINQUEST_ARTIFACT_SINK=/artifact_sink", "--env", "FINQUEST_USER_SCRIPT=/workspace/user_pipeline.py",
            "--label", f"finquest.execution_id={execution_id}",
        ]
        if self.settings.sandbox_docker_runtime:
            command += ["--runtime", self.settings.sandbox_docker_runtime]
        if self.settings.sandbox_seccomp_profile:
            command += ["--security-opt", f"seccomp={self.settings.sandbox_seccomp_profile}"]
        return [*command, self.settings.sandbox_image]

    def _docker(self, *args: str, timeout: int = 10) -> subprocess.CompletedProcess:
        operation = " ".join(args[:2]) or "command"
        try:
            return subprocess.run(
                [str(self.binary), *args], stdin=subprocess.DEVNULL, capture_output=True,
                timeout=timeout, env=self.clean_environment, check=False,
            )
        except subprocess.TimeoutExpired as exc:
            raise SandboxUnavailable(f"Docker control operation '{operation}' timed out.") from exc
        except OSError as exc:
            raise SandboxUnavailable(f"Docker control operation '{operation}' could not start.") from exc

    def container_exists(self, execution_id: str) -> bool:
        name = self.container_name(execution_id)
        inspect = self._docker("container", "inspect", name)
        if inspect.returncode == 0:
            return True
        listing = self._docker("container", "ls", "--all", "--filter", f"name=^/{name}$", "--format", "{{.Names}}")
        if listing.returncode != 0:
            raise SandboxUnavailable("The Docker daemon could not verify sandbox state.")
        return bool(listing.stdout.strip())

    def remove_container(self, execution_id: str) -> bool:
        name = self.container_name(execution_id)
        self._docker("rm", "--force", name)
        return not self.container_exists(execution_id)

    def run(
        self, execution_id: str, code_dir: Path, datasets_dir: Path, outputs_dir: Path,
        *, cancel_requested: Callable[[], bool], heartbeat: Callable[[], None],
    ) -> SandboxResult:
        started = time.monotonic()
        output = _BoundedOutput(self.limits.output_bytes)
        try:
            process = subprocess.Popen(
                self._command(execution_id, code_dir, datasets_dir, outputs_dir),
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                env=self.clean_environment,
            )
        except OSError as exc:
            raise SandboxUnavailable("The Docker sandbox process could not be started.") from exc
        threads = [
            threading.Thread(target=output.consume, args=("stdout", process.stdout), daemon=True),
            threading.Thread(target=output.consume, args=("stderr", process.stderr), daemon=True),
        ]
        for thread in threads:
            thread.start()

        forced_status: str | None = None
        last_heartbeat = 0.0
        last_control_check = 0.0
        try:
            while process.poll() is None:
                elapsed = time.monotonic() - started
                if elapsed >= self.settings.execution_heartbeat_seconds and elapsed - last_heartbeat >= self.settings.execution_heartbeat_seconds:
                    heartbeat()
                    last_heartbeat = elapsed
                if elapsed - last_control_check >= 0.5 and cancel_requested():
                    forced_status = "cancelled"
                    self._docker("stop", "--time", "1", self.container_name(execution_id), timeout=5)
                    self._docker("kill", self.container_name(execution_id), timeout=5)
                    break
                if elapsed - last_control_check >= 0.5:
                    last_control_check = elapsed
                if output.truncated:
                    forced_status = "output_limit"
                    self._docker("kill", self.container_name(execution_id), timeout=5)
                    break
                if elapsed >= self.limits.wall_seconds:
                    forced_status = "timed_out"
                    self._docker("kill", self.container_name(execution_id), timeout=5)
                    break
                time.sleep(0.2)
        except Exception:
            forced_status = "infrastructure_error"
            self._docker("kill", self.container_name(execution_id), timeout=5)

        try:
            exit_code = process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            exit_code = None
            forced_status = forced_status or "infrastructure_error"
        for thread in threads:
            thread.join(timeout=2)

        oom_killed = False
        inspect = self._docker("inspect", self.container_name(execution_id))
        if inspect.returncode == 0:
            try:
                state = json.loads(inspect.stdout)[0]["State"]
                oom_killed = bool(state.get("OOMKilled"))
                if exit_code is None:
                    exit_code = state.get("ExitCode")
            except (ValueError, KeyError, IndexError, TypeError):
                pass
        if forced_status is None and exit_code == 0 and not any(outputs_dir.iterdir()):
            copied = self._docker("cp", f"{self.container_name(execution_id)}:/outputs/.", str(outputs_dir.resolve()))
            if copied.returncode != 0 and b"no such container:path" not in copied.stderr.lower():
                forced_status = "infrastructure_error"
        if not self.remove_container(execution_id):
            raise SandboxCleanupPending("Sandbox cleanup could not be verified; the job remains leased for recovery.")

        duration_ms = round((time.monotonic() - started) * 1000)
        stdout, stderr = output.text("stdout"), output.text("stderr")
        infrastructure_diagnostic = None
        if forced_status == "cancelled":
            status, category, exit_code = "cancelled", "cancelled", None
        elif forced_status == "timed_out":
            status, category = "timed_out", "timeout"
        elif forced_status == "output_limit":
            status, category = "failed", "output_limit"
        elif forced_status == "infrastructure_error" or exit_code in {125, 126, 127}:
            infrastructure_diagnostic = _startup_diagnostic(stderr, exit_code)
            status, category, stderr = "infrastructure_error", "sandbox_startup", "The isolated runtime could not be started."
        elif oom_killed:
            status, category = "failed", "out_of_memory"
        elif exit_code == 0:
            status, category = "succeeded", None
        else:
            status = "failed"
            category = "syntax_error" if "SyntaxError" in stderr else "runtime_error"
        return SandboxResult(
            status=status, error_category=category, stdout=stdout, stderr=stderr,
            exit_code=exit_code, duration_ms=duration_ms, output_truncated=output.truncated,
            resource_usage={
                "wall_ms": duration_ms,
                "limits": {"memory_mb": self.limits.memory_mb, "cpu_cores": self.limits.cpu_cores,
                           "pids": self.limits.pid_limit, "wall_seconds": self.limits.wall_seconds},
                "oom_killed": oom_killed,
            },
            infrastructure_diagnostic=infrastructure_diagnostic,
        )
