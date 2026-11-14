"""Fast, resilient Python Workbench runner and workspace preparation for Round 1."""

from __future__ import annotations

import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from uuid import uuid4

from app.core.config import Settings
from app.execution.limits import ExecutionLimits
from app.execution.sandbox import DockerSandbox, SandboxResult, SandboxUnavailable, _BoundedOutput

ALLOWED_EXPORT_TYPES = {
    ".csv": "text/csv",
    ".json": "application/json",
    ".txt": "text/plain",
}
SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
BUNDLED_R1_LEDGER = Path(__file__).resolve().parent / "assets" / "gringotts_ledger_r1.csv"

_HARNESS_SCRIPT = '''import os
import shutil
import sys
import traceback

def _finquest_bootstrap():
    work_dir = os.environ.get("FINQUEST_WORKDIR", "/outputs")
    datasets_dir = os.environ.get("FINQUEST_DATASETS_DIR", "/datasets")
    sink_dir = os.environ.get("FINQUEST_ARTIFACT_SINK", "")
    script_path = os.environ.get("FINQUEST_USER_SCRIPT", "/workspace/user_pipeline.py")

    os.makedirs(work_dir, exist_ok=True)
    seeded_inputs = set()

    if os.path.isdir(datasets_dir):
        entries = sorted(os.listdir(datasets_dir))
        first_csv = next((name for name in entries if name.lower().endswith(".csv")), None)
        for name in entries:
            src = os.path.join(datasets_dir, name)
            dst = os.path.join(work_dir, name)
            if os.path.isfile(src) and not os.path.exists(dst):
                try:
                    os.symlink(src, dst)
                    seeded_inputs.add(name)
                except OSError:
                    shutil.copyfile(src, dst)
                    seeded_inputs.add(name)
        if first_csv:
            ledger_alias = os.path.join(work_dir, "gringotts_ledger_r1.csv")
            if not os.path.exists(ledger_alias):
                src = os.path.join(datasets_dir, first_csv)
                try:
                    os.symlink(src, ledger_alias)
                    seeded_inputs.add("gringotts_ledger_r1.csv")
                except OSError:
                    shutil.copyfile(src, ledger_alias)
                    seeded_inputs.add("gringotts_ledger_r1.csv")

    os.chdir(work_dir)
    sys.path.insert(0, work_dir)

    exit_code = 0
    try:
        with open(script_path, "r", encoding="utf-8") as handle:
            source = handle.read()
        compiled = compile(source, "audit_pipeline.py", "exec")
        namespace = {"__name__": "__main__", "__file__": "audit_pipeline.py", "__builtins__": __builtins__}
        exec(compiled, namespace, namespace)
    except SystemExit as exc:
        if exc.code is None:
            exit_code = 0
        elif isinstance(exc.code, int):
            exit_code = exc.code
        else:
            print(exc.code, file=sys.stderr)
            exit_code = 1
    except SyntaxError:
        traceback.print_exc()
        exit_code = 1
    except BaseException:
        tb_type, tb_val, tb_obj = sys.exc_info()
        frames = traceback.extract_tb(tb_obj)
        filtered = [f for f in frames if f.filename != __file__]
        sys.stderr.write("Traceback (most recent call last):\\n")
        for line in traceback.format_list(filtered):
            sys.stderr.write(line)
        for line in traceback.format_exception_only(tb_type, tb_val):
            sys.stderr.write(line)
        exit_code = 1

    if exit_code == 0 and sink_dir and os.path.isdir(sink_dir):
        allowed_exts = (".csv", ".json", ".txt")
        copied = 0
        for name in sorted(os.listdir(work_dir)):
            if name in seeded_inputs:
                continue
            candidate = os.path.join(work_dir, name)
            if os.path.islink(candidate) or not os.path.isfile(candidate):
                continue
            if not name.lower().endswith(allowed_exts):
                continue
            if os.path.getsize(candidate) < 1:
                continue
            shutil.copyfile(candidate, os.path.join(sink_dir, name))
            copied += 1
            if copied >= 5:
                break

    raise SystemExit(exit_code)

if __name__ == "__main__":
    _finquest_bootstrap()
'''


def ensure_default_round1_dataset(datasets_dir: Path) -> None:
    if not BUNDLED_R1_LEDGER.is_file():
        return
    existing_csvs = [p for p in datasets_dir.iterdir() if p.is_file() and p.suffix.lower() == ".csv"]
    ledger_target = datasets_dir / "gringotts_ledger_r1.csv"
    if not ledger_target.exists():
        if existing_csvs:
            shutil.copyfile(existing_csvs[0], ledger_target)
        else:
            shutil.copyfile(BUNDLED_R1_LEDGER, ledger_target)
        ledger_target.chmod(0o444)
    alias_target = datasets_dir / "dataset_1.csv"
    if not alias_target.exists():
        shutil.copyfile(ledger_target, alias_target)
        alias_target.chmod(0o444)


def prepare_execution_workspace(
    code_dir: Path,
    datasets_dir: Path,
    outputs_dir: Path,
    source_code: str,
    *,
    include_default_r1_ledger: bool = True,
) -> None:
    for directory in (code_dir, datasets_dir, outputs_dir):
        directory.mkdir(parents=True, exist_ok=True, mode=0o755)
        directory.chmod(0o755)
    outputs_dir.chmod(0o777)

    if include_default_r1_ledger:
        ensure_default_round1_dataset(datasets_dir)

    user_script = code_dir / "user_pipeline.py"
    user_script.write_text(source_code, encoding="utf-8", newline="\n")
    user_script.chmod(0o444)

    harness = code_dir / "main.py"
    harness.write_text(_HARNESS_SCRIPT, encoding="utf-8", newline="\n")
    harness.chmod(0o444)


class LocalPythonSandbox:
    """Isolated Python (`-I -B`) subprocess runner when Docker is unavailable or disabled."""

    def __init__(self, settings: Settings):
        self.settings = settings
        self.limits = ExecutionLimits.from_settings(settings)

    def run(
        self,
        execution_id: str,
        code_dir: Path,
        datasets_dir: Path,
        outputs_dir: Path,
        *,
        cancel_requested=lambda: False,
        heartbeat=lambda: None,
    ) -> SandboxResult:
        started = time.monotonic()
        output = _BoundedOutput(self.limits.output_bytes)
        work_dir = code_dir.parent / "work"
        work_dir.mkdir(parents=True, exist_ok=True, mode=0o755)
        tmp_dir = code_dir.parent / "tmp"
        tmp_dir.mkdir(parents=True, exist_ok=True, mode=0o755)

        env = {
            "PATH": os.environ.get("PATH", ""),
            "HOME": str(tmp_dir),
            "TMPDIR": str(tmp_dir),
            "TEMP": str(tmp_dir),
            "TMP": str(tmp_dir),
            "PYTHONHASHSEED": "0",
            "PYTHONDONTWRITEBYTECODE": "1",
            "PYTHONUNBUFFERED": "1",
            "PYTHONIOENCODING": "utf-8",
            "MPLCONFIGDIR": str(tmp_dir / "matplotlib"),
            "OPENBLAS_NUM_THREADS": "1",
            "OMP_NUM_THREADS": "1",
            "MKL_NUM_THREADS": "1",
            "NUMEXPR_NUM_THREADS": "1",
            "FINQUEST_WORKDIR": str(work_dir.resolve()),
            "FINQUEST_DATASETS_DIR": str(datasets_dir.resolve()),
            "FINQUEST_ARTIFACT_SINK": str(outputs_dir.resolve()),
            "FINQUEST_USER_SCRIPT": str((code_dir / "user_pipeline.py").resolve()),
        }
        if os.name == "nt":
            env["SystemRoot"] = os.environ.get("SystemRoot", r"C:\Windows")

        process = subprocess.Popen(
            [sys.executable, "-I", "-B", str((code_dir / "main.py").resolve())],
            cwd=str(work_dir.resolve()),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            env=env,
        )
        threads = [
            threading.Thread(target=output.consume, args=("stdout", process.stdout), daemon=True),
            threading.Thread(target=output.consume, args=("stderr", process.stderr), daemon=True),
        ]
        for thread in threads:
            thread.start()

        forced_status: str | None = None
        last_heartbeat = 0.0
        while process.poll() is None:
            elapsed = time.monotonic() - started
            if elapsed - last_heartbeat >= self.settings.execution_heartbeat_seconds:
                heartbeat()
                last_heartbeat = elapsed
            if cancel_requested():
                forced_status = "cancelled"
                process.kill()
                break
            if output.truncated:
                forced_status = "output_limit"
                process.kill()
                break
            if elapsed >= self.limits.wall_seconds:
                forced_status = "timed_out"
                process.kill()
                break
            time.sleep(0.05)

        try:
            exit_code = process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()
            exit_code = 1
            forced_status = forced_status or "timed_out"
        for thread in threads:
            thread.join(timeout=2)

        duration_ms = max(1, round((time.monotonic() - started) * 1000))
        stdout, stderr = output.text("stdout"), output.text("stderr")
        if forced_status == "cancelled":
            status, category, exit_code = "cancelled", "cancelled", None
        elif forced_status == "timed_out":
            status, category = "timed_out", "timeout"
        elif forced_status == "output_limit":
            status, category = "failed", "output_limit"
        elif exit_code == 0:
            status, category = "succeeded", None
        else:
            status = "failed"
            category = "syntax_error" if "SyntaxError" in stderr else "runtime_error"

        return SandboxResult(
            status=status,
            error_category=category,
            stdout=stdout,
            stderr=stderr,
            exit_code=exit_code,
            duration_ms=duration_ms,
            output_truncated=output.truncated,
            resource_usage={
                "wall_ms": duration_ms,
                "engine": f"local-cpython-{sys.version_info.major}.{sys.version_info.minor}",
                "limits": {
                    "memory_mb": self.limits.memory_mb,
                    "wall_seconds": self.limits.wall_seconds,
                },
            },
        )


def collect_inline_exports(outputs_dir: Path, max_files: int = 5, max_bytes: int = 5 * 1024 * 1024) -> list[dict]:
    if not outputs_dir.is_dir():
        return []
    exports: list[dict] = []
    total_bytes = 0
    for entry in sorted(outputs_dir.iterdir(), key=lambda p: p.name):
        if len(exports) >= max_files:
            break
        if entry.is_symlink() or not entry.is_file():
            continue
        media_type = ALLOWED_EXPORT_TYPES.get(entry.suffix.lower())
        if not media_type or not SAFE_FILENAME_RE.fullmatch(entry.name):
            continue
        size = entry.stat().st_size
        if size < 1 or total_bytes + size > max_bytes:
            continue
        raw = entry.read_bytes()
        total_bytes += size
        text_content = raw.decode("utf-8", errors="replace")
        row_count = (
            max(0, len([line for line in text_content.splitlines() if line.strip()]) - 1)
            if media_type == "text/csv"
            else len(text_content.splitlines())
        )
        exports.append({
            "filename": entry.name,
            "media_type": media_type,
            "size_bytes": size,
            "sha256": hashlib.sha256(raw).hexdigest(),
            "row_count": row_count,
            "content": text_content,
        })
    return exports


def execute_workbench_code(settings: Settings, source_code: str, extra_datasets: list[Path] | None = None) -> dict:
    execution_id = str(uuid4())
    with tempfile.TemporaryDirectory(prefix="finquest-wb-") as temp_root:
        staging = Path(temp_root)
        staging.chmod(0o755)
        code_dir = staging / "code"
        datasets_dir = staging / "datasets"
        outputs_dir = staging / "outputs"
        datasets_dir.mkdir(parents=True, exist_ok=True, mode=0o755)
        for index, ds_path in enumerate(extra_datasets or [], start=1):
            if ds_path.is_file():
                target = datasets_dir / f"dataset_{index}{ds_path.suffix.lower()}"
                shutil.copyfile(ds_path, target)
                target.chmod(0o444)

        prepare_execution_workspace(
            code_dir, datasets_dir, outputs_dir, source_code, include_default_r1_ledger=True
        )

        result: SandboxResult | None = None
        if settings.sandbox_engine in {"docker", "auto"}:
            docker_sandbox = DockerSandbox(settings)
            try:
                docker_sandbox.assert_available()
                result = docker_sandbox.run(
                    execution_id,
                    code_dir,
                    datasets_dir,
                    outputs_dir,
                    cancel_requested=lambda: False,
                    heartbeat=lambda: None,
                )
                if result.status == "infrastructure_error":
                    result = None
            except SandboxUnavailable:
                result = None

        if result is None:
            local_sandbox = LocalPythonSandbox(settings)
            result = local_sandbox.run(execution_id, code_dir, datasets_dir, outputs_dir)

        exports = collect_inline_exports(outputs_dir) if result.status == "succeeded" else []
        return {
            "execution_id": execution_id,
            "status": result.status,
            "stdout": result.stdout,
            "stderr": result.stderr,
            "exit_code": result.exit_code,
            "duration_ms": result.duration_ms,
            "runtime_identifier": settings.execution_runtime_identifier,
            "output_truncated": result.output_truncated,
            "error_category": result.error_category,
            "exported_files": exports,
        }
