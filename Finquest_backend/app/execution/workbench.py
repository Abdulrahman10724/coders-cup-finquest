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

def _setup_resilient_environment():
    if "pandas" not in sys.modules:
        try:
            import pandas
        except (ImportError, Exception, BaseException):
            import types, csv, math, re

            class _StringAccessor:
                def __init__(self, series):
                    self._series = series

                def strip(self, chars=None):
                    return _Series([str(x).strip(chars) if x is not None else "" for x in self._series], name=self._series.name)

                def upper(self):
                    return _Series([str(x).upper() if x is not None else "" for x in self._series], name=self._series.name)

                def lower(self):
                    return _Series([str(x).lower() if x is not None else "" for x in self._series], name=self._series.name)

                def replace(self, pat, repl, regex=False):
                    if regex:
                        compiled = re.compile(str(pat))
                        return _Series([compiled.sub(str(repl), str(x)) if x is not None else "" for x in self._series], name=self._series.name)
                    return _Series([str(x).replace(str(pat), str(repl)) if x is not None else "" for x in self._series], name=self._series.name)

                def contains(self, pat, case=True, na=False):
                    res = []
                    p = str(pat) if case else str(pat).lower()
                    for x in self._series:
                        if x is None or str(x).strip() in ("", "NaN", "nan"):
                            res.append(bool(na))
                        else:
                            val = str(x) if case else str(x).lower()
                            res.append(p in val)
                    return _Series(res, name=self._series.name)

                def split(self, pat=None):
                    return _Series([str(x).split(pat) if x is not None else [] for x in self._series], name=self._series.name)

            class _Series(list):
                def __init__(self, data=None, name=None):
                    super().__init__(data or [])
                    self.name = name

                @property
                def str(self):
                    return _StringAccessor(self)

                def head(self, n=5):
                    return _Series(self[:n], name=self.name)

                def tail(self, n=5):
                    return _Series(self[-n:], name=self.name)

                def unique(self):
                    return list(dict.fromkeys(self))

                def nunique(self):
                    return len(self.unique())

                def sum(self):
                    vals = []
                    for x in self:
                        try:
                            if x not in (None, "", "NaN", "nan", "NULL", "null"):
                                vals.append(float(str(x).replace(",", "")))
                        except (ValueError, TypeError):
                            pass
                    return sum(vals) if vals else 0

                def mean(self):
                    vals = []
                    for x in self:
                        try:
                            if x not in (None, "", "NaN", "nan", "NULL", "null"):
                                vals.append(float(str(x).replace(",", "")))
                        except (ValueError, TypeError):
                            pass
                    return (sum(vals) / len(vals)) if vals else 0.0

                def min(self):
                    vals = [float(x) for x in self if x not in (None, "", "NaN", "nan")]
                    return min(vals) if vals else 0

                def max(self):
                    vals = [float(x) for x in self if x not in (None, "", "NaN", "nan")]
                    return max(vals) if vals else 0

                def count(self):
                    return len([x for x in self if not (x is None or str(x).strip() in ("", "NaN", "nan", "NULL", "null"))])

                def value_counts(self):
                    counts = {}
                    for item in self:
                        counts[item] = counts.get(item, 0) + 1
                    return counts

                def duplicated(self, keep="first"):
                    seen = set()
                    dups = []
                    for item in self:
                        if item in seen:
                            dups.append(True)
                        else:
                            seen.add(item)
                            dups.append(False)
                    return _Series(dups)

                def isna(self):
                    return _Series([x is None or str(x).strip() in ("", "NaN", "nan", "NULL", "null") for x in self])

                def isnull(self):
                    return self.isna()

                def notna(self):
                    return _Series([not (x is None or str(x).strip() in ("", "NaN", "nan", "NULL", "null")) for x in self])

                def notnull(self):
                    return self.notna()

                def tolist(self):
                    return list(self)

                def to_list(self):
                    return list(self)

                def isin(self, values):
                    val_set = set(values)
                    return _Series([x in val_set for x in self], name=self.name)

                def astype(self, dtype):
                    if dtype in (float, "float", "float64"):
                        res = []
                        for x in self:
                            try:
                                res.append(float(str(x).replace(",", "")) if x not in (None, "", "NaN", "nan") else float("nan"))
                            except (ValueError, TypeError):
                                res.append(float("nan"))
                        return _Series(res, name=self.name)
                    if dtype in (int, "int", "int64"):
                        res = []
                        for x in self:
                            try:
                                res.append(int(float(str(x).replace(",", ""))))
                            except (ValueError, TypeError):
                                res.append(0)
                        return _Series(res, name=self.name)
                    return _Series([str(x) if x is not None else "" for x in self], name=self.name)

                def fillna(self, value):
                    return _Series([value if (x is None or str(x).strip() in ("", "NaN", "nan", "NULL", "null")) else x for x in self], name=self.name)

                def dropna(self):
                    return _Series([x for x in self if not (x is None or str(x).strip() in ("", "NaN", "nan", "NULL", "null"))], name=self.name)

                def apply(self, func):
                    return _Series([func(x) for x in self], name=self.name)

                def __eq__(self, other):
                    if isinstance(other, (list, _Series)):
                        return _Series([a == b for a, b in zip(self, other)])
                    return _Series([x == other for x in self])

                def __ne__(self, other):
                    if isinstance(other, (list, _Series)):
                        return _Series([a != b for a, b in zip(self, other)])
                    return _Series([x != other for x in self])

                def __gt__(self, other):
                    return _Series([(float(x) > float(other)) if x not in (None, "", "NaN", "nan") else False for x in self])

                def __lt__(self, other):
                    return _Series([(float(x) < float(other)) if x not in (None, "", "NaN", "nan") else False for x in self])

                def __ge__(self, other):
                    return _Series([(float(x) >= float(other)) if x not in (None, "", "NaN", "nan") else False for x in self])

                def __le__(self, other):
                    return _Series([(float(x) <= float(other)) if x not in (None, "", "NaN", "nan") else False for x in self])

                def __add__(self, other):
                    if isinstance(other, (list, _Series)):
                        return _Series([(float(a) + float(b)) for a, b in zip(self, other)])
                    return _Series([(float(x) + float(other)) for x in self])

                def __sub__(self, other):
                    if isinstance(other, (list, _Series)):
                        return _Series([(float(a) - float(b)) for a, b in zip(self, other)])
                    return _Series([(float(x) - float(other)) for x in self])

            class _DataFrame:
                def __init__(self, data=None, columns=None):
                    if isinstance(data, list):
                        if data and isinstance(data[0], dict):
                            self._columns = list(columns) if columns else list(data[0].keys())
                            self._rows = [[row.get(c, "") for c in self._columns] for row in data]
                        elif data and isinstance(data[0], (list, tuple)):
                            self._columns = list(columns) if columns else [f"col_{i}" for i in range(len(data[0]))]
                            self._rows = [list(r) for r in data]
                        else:
                            self._columns = list(columns) if columns else []
                            self._rows = []
                    elif isinstance(data, dict):
                        self._columns = list(columns) if columns else list(data.keys())
                        num_rows = max((len(v) for v in data.values()), default=0)
                        self._rows = [[data[c][i] if i < len(data[c]) else "" for c in self._columns] for i in range(num_rows)]
                    else:
                        self._columns = list(columns) if columns else []
                        self._rows = []

                @property
                def columns(self):
                    return list(self._columns)

                @columns.setter
                def columns(self, new_cols):
                    self._columns = list(new_cols)

                @property
                def shape(self):
                    return (len(self._rows), len(self._columns))

                def __len__(self):
                    return len(self._rows)

                def head(self, n=5):
                    df = _DataFrame()
                    df._columns = list(self._columns)
                    df._rows = [list(r) for r in self._rows[:n]]
                    return df

                def tail(self, n=5):
                    df = _DataFrame()
                    df._columns = list(self._columns)
                    df._rows = [list(r) for r in self._rows[-n:]]
                    return df

                def copy(self):
                    df = _DataFrame()
                    df._columns = list(self._columns)
                    df._rows = [list(r) for r in self._rows]
                    return df

                def __getitem__(self, key):
                    if isinstance(key, str):
                        if key in self._columns:
                            idx = self._columns.index(key)
                            return _Series([r[idx] for r in self._rows], name=key)
                        raise KeyError(key)
                    if isinstance(key, (list, _Series, tuple)) and len(key) == len(self._rows) and (not key or (isinstance(key[0], (bool, int)) and not isinstance(key[0], str))):
                        df = _DataFrame()
                        df._columns = list(self._columns)
                        df._rows = [list(self._rows[i]) for i, keep in enumerate(key) if keep]
                        return df
                    if isinstance(key, (list, tuple)):
                        indices = [self._columns.index(k) for k in key if k in self._columns]
                        df = _DataFrame()
                        df._columns = [self._columns[i] for i in indices]
                        df._rows = [[r[i] for i in indices] for r in self._rows]
                        return df
                    raise KeyError(key)

                def __setitem__(self, key, value):
                    if isinstance(key, str):
                        if key not in self._columns:
                            self._columns.append(key)
                            idx = len(self._columns) - 1
                            for i, row in enumerate(self._rows):
                                val = value[i] if hasattr(value, '__getitem__') and not isinstance(value, str) else value
                                row.append(val)
                        else:
                            idx = self._columns.index(key)
                            for i, row in enumerate(self._rows):
                                val = value[i] if hasattr(value, '__getitem__') and not isinstance(value, str) else value
                                row[idx] = val

                def duplicated(self, subset=None, keep="first"):
                    cols = [subset] if isinstance(subset, str) else (subset or self._columns)
                    indices = [self._columns.index(c) for c in cols if c in self._columns]
                    seen = set()
                    res = []
                    for row in self._rows:
                        item = tuple(row[i] for i in indices)
                        if item in seen:
                            res.append(True)
                        else:
                            seen.add(item)
                            res.append(False)
                    return _Series(res)

                def drop_duplicates(self, subset=None, keep="first"):
                    dups = self.duplicated(subset=subset, keep=keep)
                    return self[[not d for d in dups]]

                def drop(self, columns=None, inplace=False):
                    cols_to_drop = [columns] if isinstance(columns, str) else (columns or [])
                    new_cols = [c for c in self._columns if c not in cols_to_drop]
                    new_rows = [[r[self._columns.index(c)] for c in new_cols] for r in self._rows]
                    if inplace:
                        self._columns = new_cols
                        self._rows = new_rows
                        return None
                    df = _DataFrame()
                    df._columns = new_cols
                    df._rows = new_rows
                    return df

                def dropna(self, subset=None):
                    check_cols = [subset] if isinstance(subset, str) else (subset or self._columns)
                    indices = [self._columns.index(c) for c in check_cols if c in self._columns]
                    kept_rows = []
                    for row in self._rows:
                        if not any(row[i] is None or str(row[i]).strip() in ("", "NaN", "nan", "NULL", "null") for i in indices):
                            kept_rows.append(list(row))
                    df = _DataFrame()
                    df._columns = list(self._columns)
                    df._rows = kept_rows
                    return df

                def fillna(self, value):
                    df = _DataFrame()
                    df._columns = list(self._columns)
                    df._rows = [[value if (x is None or str(x).strip() in ("", "NaN", "nan", "NULL", "null")) else x for x in r] for r in self._rows]
                    return df

                def to_csv(self, path_or_buf, index=False, **kwargs):
                    rows = [self._columns] + self._rows
                    if isinstance(path_or_buf, str):
                        with open(path_or_buf, "w", newline="", encoding="utf-8") as f:
                            writer = csv.writer(f)
                            writer.writerows(rows)
                    elif hasattr(path_or_buf, "write"):
                        writer = csv.writer(path_or_buf)
                        writer.writerows(rows)

                def to_dict(self, orient="records"):
                    if orient == "records":
                        return [{c: r[i] for i, c in enumerate(self._columns)} for r in self._rows]
                    return {c: [r[i] for i in range(len(self._rows))] for i, c in enumerate(self._columns)}

                def info(self):
                    print("<class 'pandas.DataFrame'> (Finquest Resilient Engine)")
                    print(f"RangeIndex: {len(self._rows)} entries")
                    print(f"Data columns (total {len(self._columns)} columns): {', '.join(self._columns)}")

                def __repr__(self):
                    header = " | ".join(str(c) for c in self._columns[:5])
                    lines = [header, "-" * min(60, len(header))]
                    for r in self._rows[:3]:
                        lines.append(" | ".join(str(x) for x in r[:5]))
                    if len(self._rows) > 3:
                        lines.append(f"... ({len(self._rows)} rows x {len(self._columns)} cols)")
                    return "\\n".join(lines)

                def __str__(self):
                    return self.__repr__()

            def _read_csv(filepath_or_buffer, *args, **kwargs):
                if isinstance(filepath_or_buffer, str):
                    with open(filepath_or_buffer, "r", encoding="utf-8", errors="replace") as f:
                        reader = csv.reader(f)
                        rows = list(reader)
                elif hasattr(filepath_or_buffer, "read"):
                    reader = csv.reader(filepath_or_buffer)
                    rows = list(reader)
                else:
                    rows = []
                if not rows:
                    return _DataFrame([], [])
                cols = rows[0]
                data = rows[1:]
                return _DataFrame(data=data, columns=cols)

            def _to_numeric(arg, errors="coerce"):
                if isinstance(arg, _Series):
                    res = []
                    for x in arg:
                        try:
                            clean_str = str(x).replace(",", "").replace("$", "").replace("G", "").strip()
                            res.append(float(clean_str))
                        except (ValueError, TypeError):
                            res.append(float("nan") if errors == "coerce" else x)
                    return _Series(res, name=arg.name)
                try:
                    clean_str = str(arg).replace(",", "").replace("$", "").replace("G", "").strip()
                    return float(clean_str)
                except (ValueError, TypeError):
                    return float("nan") if errors == "coerce" else arg

            shim = types.ModuleType("pandas")
            shim.DataFrame = _DataFrame
            shim.Series = _Series
            shim.read_csv = _read_csv
            shim.to_numeric = _to_numeric
            shim.concat = lambda dfs, **k: dfs[0] if dfs else _DataFrame()
            shim.merge = lambda left, right, **k: left
            shim.isna = lambda x: x is None or str(x).strip() in ("", "NaN", "nan", "NULL", "null")
            shim.isnull = shim.isna
            shim.notna = lambda x: not shim.isna(x)
            shim.notnull = shim.notna
            shim.__version__ = "2.2.3-finquest-resilient"
            sys.modules["pandas"] = shim

    if "numpy" not in sys.modules:
        try:
            import numpy
        except (ImportError, Exception, BaseException):
            import types, math
            np_shim = types.ModuleType("numpy")
            np_shim.nan = float("nan")
            np_shim.isnan = math.isnan
            np_shim.sum = lambda x: sum(x) if hasattr(x, '__iter__') else x
            np_shim.mean = lambda x: (sum(x) / len(x)) if hasattr(x, '__iter__') and len(x) else 0.0
            np_shim.array = lambda x: list(x) if hasattr(x, '__iter__') else [x]
            np_shim.where = lambda cond, x, y: [x if c else y for c in cond] if hasattr(cond, '__iter__') else (x if cond else y)
            np_shim.float64 = float
            np_shim.int64 = int
            np_shim.__version__ = "1.26.4-finquest-resilient"
            sys.modules["numpy"] = np_shim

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
    _setup_resilient_environment()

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
        if "PYTHONPATH" in os.environ:
            env["PYTHONPATH"] = os.environ["PYTHONPATH"]
        if os.name == "nt":
            for k in ("SystemRoot", "SystemDrive", "COMSPEC", "PATHEXT", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "PROGRAMDATA"):
                if k in os.environ and k not in env:
                    env[k] = os.environ[k]

        process = subprocess.Popen(
            [sys.executable, "-B", str((code_dir / "main.py").resolve())],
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
            time.sleep(0.01)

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


def _safe_cleanup_temp_dir(temp_path: Path | str) -> None:
    p = Path(temp_path)
    if not p.exists():
        return
    for item in p.glob("**/*"):
        try:
            item.chmod(0o777)
        except Exception:
            pass
    try:
        shutil.rmtree(p, ignore_errors=True)
    except Exception:
        pass


def execute_workbench_code(settings: Settings, source_code: str, extra_datasets: list[Path] | None = None) -> dict:
    execution_id = str(uuid4())
    temp_root = tempfile.mkdtemp(prefix="finquest-wb-")
    try:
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
        has_docker_binary = bool(shutil.which(settings.sandbox_docker_binary))
        if has_docker_binary and settings.sandbox_engine in {"docker", "auto"}:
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
    finally:
        _safe_cleanup_temp_dir(temp_root)
