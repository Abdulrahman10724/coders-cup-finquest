"""Fork server ("zygote") for Round 1 workbench runs on POSIX hosts.

Why
---
Starting a fresh interpreter and importing pandas costs ~0.5 s of CPU and ~65 MB of RAM per
run (several seconds on a shared Render core). The old design paid that on every run and also
kept 16 idle pre-started interpreters (~1 GB) per server process, which crashed small
instances before the first run.

How
---
One helper process (the zygote) imports pandas/numpy once, then ``fork()``s a child per run:

* The child starts in about a millisecond with pandas already loaded; its memory pages are
  shared copy-on-write with the zygote. ``gc.freeze()`` in the zygote keeps the garbage
  collector from writing to, and so copying, those shared pages in every child.
* The zygote is single-threaded and forks only from its main loop (forking a multi-threaded
  process is unsafe). Child exits are collected with SIGCHLD and ``waitpid(WNOHANG)`` through
  a self-pipe, so there are never zombies.
* Each child gets its own process group (so a timeout kills grandchildren too) and kernel
  limits: CPU seconds, address space, file size and no core dumps.
* stdout/stderr go to files in the run's private temp dir, which the server reads afterwards
  with a byte budget, so a chatty script can never block on a full pipe.

The server talks to the zygote over its stdin/stdout with one JSON object per line. The
zygote is started lazily on the first server-side run: when teams run code in the browser,
it never starts at all. If it dies, pending runs fail over to the plain subprocess runner
and it restarts on a later run.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import select
import signal
import subprocess
import sys
import tempfile
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path

_ZYGOTE_MAIN = '''

def _fq_child(job, wake_r, wake_w):
    import io, resource, signal, tempfile
    try:
        signal.set_wakeup_fd(-1)
        signal.signal(signal.SIGCHLD, signal.SIG_DFL)
        os.close(wake_r)
        os.close(wake_w)
        os.setpgid(0, 0)
        out_fd = os.open(job["stdout"], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        err_fd = os.open(job["stderr"], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        null_fd = os.open(os.devnull, os.O_RDONLY)
        os.dup2(null_fd, 0)
        os.dup2(out_fd, 1)
        os.dup2(err_fd, 2)
        for fd in (out_fd, err_fd, null_fd):
            os.close(fd)
        sys.stdout = io.TextIOWrapper(io.FileIO(1, "w", closefd=False), encoding="utf-8", errors="replace", line_buffering=False)
        sys.stderr = io.TextIOWrapper(io.FileIO(2, "w", closefd=False), encoding="utf-8", errors="backslashreplace", line_buffering=True)

        page = os.sysconf("SC_PAGE_SIZE")
        with open("/proc/self/statm") as handle:
            mapped = int(handle.read().split()[0]) * page
        address_space = mapped + int(job["memory_mb"]) * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_AS, (address_space, address_space))
        cpu = int(job["cpu_seconds"])
        resource.setrlimit(resource.RLIMIT_CPU, (cpu, cpu + 1))
        fsize = int(job["file_bytes"])
        resource.setrlimit(resource.RLIMIT_FSIZE, (fsize, fsize))
        resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
        signal.signal(signal.SIGXFSZ, signal.SIG_IGN)

        os.environ.update(job["env"])
        tempfile.tempdir = None
        os.chdir(job["cwd"])
        _finquest_bootstrap()
    except BaseException:
        try:
            import traceback
            traceback.print_exc()
            sys.stderr.flush()
        finally:
            os._exit(70)
    os._exit(0)


def _fq_zygote():
    import gc, json, select, signal
    try:
        import numpy  # noqa: F401  preload once; every child inherits it through fork
        import pandas  # noqa: F401
    except Exception:
        _setup_resilient_environment()
    gc.collect()
    gc.freeze()

    wake_r, wake_w = os.pipe()
    os.set_blocking(wake_r, False)
    os.set_blocking(wake_w, False)
    signal.set_wakeup_fd(wake_w)
    signal.signal(signal.SIGCHLD, lambda *_: None)
    children = {}

    def send(message):
        os.write(1, (json.dumps(message) + "\\n").encode("utf-8"))

    def reap():
        while True:
            try:
                pid, status = os.waitpid(-1, os.WNOHANG)
            except ChildProcessError:
                return
            if pid == 0:
                return
            job_id = children.pop(pid, None)
            if job_id is not None:
                send({"id": job_id, "exit": os.waitstatus_to_exitcode(status)})

    send({"ready": True})
    buffer = b""
    while True:
        try:
            readable, _, _ = select.select([0, wake_r], [], [])
        except InterruptedError:
            continue
        if wake_r in readable:
            try:
                while os.read(wake_r, 512):
                    pass
            except BlockingIOError:
                pass
        if 0 in readable:
            chunk = os.read(0, 65536)
            if not chunk:
                for pid in list(children):
                    try:
                        os.killpg(pid, signal.SIGKILL)
                    except OSError:
                        pass
                os._exit(0)
            buffer += chunk
            while b"\\n" in buffer:
                line, buffer = buffer.split(b"\\n", 1)
                job = json.loads(line)
                pid = os.fork()
                if pid == 0:
                    _fq_child(job, wake_r, wake_w)
                children[pid] = job["id"]
                send({"id": job["id"], "pid": pid})
        reap()


if __name__ == "__main__":
    if "--fq-zygote" in sys.argv:
        _fq_zygote()
    else:
        _finquest_bootstrap()
'''


def build_zygote_source(harness_script: str) -> str:
    entry = 'if __name__ == "__main__":\n    _finquest_bootstrap()\n'
    if entry not in harness_script:
        raise RuntimeError("The workbench harness entry point changed; update the fork server.")
    return harness_script.replace(entry, "") + _ZYGOTE_MAIN


def effective_cpu_count() -> float:
    """CPUs this container may really use (cgroup quota), not the host's core count."""
    try:
        quota, period = Path("/sys/fs/cgroup/cpu.max").read_text().split()[:2]
        if quota != "max":
            return max(0.1, int(quota) / int(period))
    except (OSError, ValueError):
        pass
    try:
        quota = int(Path("/sys/fs/cgroup/cpu/cpu.cfs_quota_us").read_text())
        period = int(Path("/sys/fs/cgroup/cpu/cpu.cfs_period_us").read_text())
        if quota > 0 and period > 0:
            return max(0.1, quota / period)
    except (OSError, ValueError):
        pass
    try:
        return float(len(os.sched_getaffinity(0)))
    except (AttributeError, OSError):
        return float(os.cpu_count() or 1)


def auto_concurrency() -> int:
    """CPU-bound runs: more than ~2 per CPU only adds memory and context switches."""
    return max(2, min(32, math.ceil(effective_cpu_count() * 2)))


@dataclass
class _Job:
    pid: int | None = None
    exit_code: int | None = None
    crashed: bool = False
    started: threading.Event = field(default_factory=threading.Event)
    done: threading.Event = field(default_factory=threading.Event)


@dataclass
class ForkRunOutcome:
    exit_code: int | None
    forced_status: str | None  # "timed_out" | "output_limit" | None
    stdout_bytes: bytes
    stderr_bytes: bytes
    truncated: bool
    duration_ms: int


class ForkServerUnavailable(RuntimeError):
    pass


class ForkServer:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._write_lock = threading.Lock()
        self._proc: subprocess.Popen | None = None
        self._jobs: dict[int, _Job] = {}
        self._next_id = 1
        self._retry_after = 0.0

    @staticmethod
    def supported() -> bool:
        return os.name == "posix" and hasattr(os, "fork") and Path("/proc/self/statm").exists()

    def _zygote_path(self, harness_script: str) -> Path:
        source = build_zygote_source(harness_script)
        digest = hashlib.sha256(source.encode("utf-8")).hexdigest()[:12]
        shm = Path("/dev/shm")
        base = shm if shm.is_dir() and os.access(shm, os.W_OK | os.X_OK) else Path(tempfile.gettempdir())
        directory = base / "finquest-shared-runtime"
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / f"zygote_{digest}.py"
        if not path.is_file():
            temporary = path.with_suffix(f".{os.getpid()}.tmp")
            temporary.write_text(source, encoding="utf-8", newline="\n")
            os.replace(temporary, path)
        return path

    def _ensure(self, harness_script: str, env: dict[str, str]) -> subprocess.Popen:
        with self._lock:
            if self._proc is not None and self._proc.poll() is None:
                return self._proc
            if time.monotonic() < self._retry_after:
                raise ForkServerUnavailable("fork server is restarting")
            path = self._zygote_path(harness_script)
            proc = subprocess.Popen(
                [sys.executable, "-B", str(path), "--fq-zygote"],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                env=env,
                start_new_session=True,
            )
            assert proc.stdout is not None
            ready, _, _ = select.select([proc.stdout], [], [], 60.0)
            line = proc.stdout.readline() if ready else b""
            if b'"ready"' not in line:
                proc.kill()
                self._retry_after = time.monotonic() + 10.0
                raise ForkServerUnavailable("fork server did not start")
            self._proc = proc
            threading.Thread(target=self._reader, args=(proc,), daemon=True, name="finquest-zygote-reader").start()
            return proc

    def _reader(self, proc: subprocess.Popen) -> None:
        assert proc.stdout is not None
        for raw in proc.stdout:
            try:
                message = json.loads(raw)
            except ValueError:
                continue
            with self._lock:
                job = self._jobs.get(message.get("id"))
            if job is None:
                continue
            if "pid" in message:
                job.pid = int(message["pid"])
                job.started.set()
            if "exit" in message:
                job.exit_code = int(message["exit"])
                job.done.set()
        # The zygote died: every run it still owned has failed.
        with self._lock:
            orphans = list(self._jobs.values())
            if self._proc is proc:
                self._proc = None
                self._retry_after = time.monotonic() + 2.0
        for job in orphans:
            job.crashed = True
            job.started.set()
            job.done.set()

    def run(
        self,
        harness_script: str,
        *,
        base_env: dict[str, str],
        job_env: dict[str, str],
        cwd: Path,
        stdout_path: Path,
        stderr_path: Path,
        wall_seconds: float,
        memory_mb: int,
        output_limit: int,
        file_bytes: int,
    ) -> ForkRunOutcome:
        proc = self._ensure(harness_script, base_env)
        job = _Job()
        with self._lock:
            job_id = self._next_id
            self._next_id += 1
            self._jobs[job_id] = job
        started = time.monotonic()
        forced: str | None = None
        try:
            request = {
                "id": job_id,
                "cwd": str(cwd),
                "stdout": str(stdout_path),
                "stderr": str(stderr_path),
                "env": job_env,
                "memory_mb": memory_mb,
                # Backstop only: a little above the wall limit, so a busy loop is reported as
                # "timed out" by the wall clock instead of racing the kernel's CPU limit.
                "cpu_seconds": math.ceil(wall_seconds) + 3,
                "file_bytes": file_bytes,
            }
            try:
                with self._write_lock:
                    assert proc.stdin is not None
                    proc.stdin.write((json.dumps(request) + "\n").encode("utf-8"))
                    proc.stdin.flush()
            except (BrokenPipeError, OSError) as exc:
                raise ForkServerUnavailable("fork server pipe closed") from exc
            if not job.started.wait(10.0) or job.crashed:
                raise ForkServerUnavailable("fork server did not start the run")

            deadline = started + wall_seconds
            while not job.done.wait(0.02):
                if _size(stdout_path) + _size(stderr_path) > output_limit:
                    forced = "output_limit"
                    _kill_group(job.pid)
                    break
                if time.monotonic() >= deadline:
                    forced = "timed_out"
                    _kill_group(job.pid)
                    break
            job.done.wait(5.0)
            if job.crashed:
                raise ForkServerUnavailable("fork server stopped during the run")
            # Reap anything the script left running in its process group.
            _kill_group(job.pid)
        finally:
            with self._lock:
                self._jobs.pop(job_id, None)

        stdout_bytes, stderr_bytes, truncated = _read_bounded(stdout_path, stderr_path, output_limit)
        if forced == "output_limit":
            truncated = True
        return ForkRunOutcome(
            exit_code=job.exit_code,
            forced_status=forced or ("output_limit" if truncated else None),
            stdout_bytes=stdout_bytes,
            stderr_bytes=stderr_bytes,
            truncated=truncated,
            duration_ms=max(1, round((time.monotonic() - started) * 1000)),
        )


def _size(path: Path) -> int:
    try:
        return path.stat().st_size
    except OSError:
        return 0


def _kill_group(pid: int | None) -> None:
    if not pid:
        return
    try:
        os.killpg(pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError, OSError):
        pass


def _read_bounded(stdout_path: Path, stderr_path: Path, limit: int) -> tuple[bytes, bytes, bool]:
    def read(path: Path, budget: int) -> bytes:
        try:
            with path.open("rb") as handle:
                return handle.read(max(0, budget))
        except OSError:
            return b""

    total = _size(stdout_path) + _size(stderr_path)
    out = read(stdout_path, limit)
    err = read(stderr_path, limit - len(out))
    return out, err, total > limit


FORK_SERVER = ForkServer()
