"""Fork-server workbench runs: same results as a fresh interpreter, with kernel-enforced limits."""
import os
import signal
import time

import pytest

from app.core.config import Settings
from app.execution import workbench
from app.execution.forkserver import FORK_SERVER, auto_concurrency, effective_cpu_count

pytestmark = pytest.mark.skipif(not FORK_SERVER.supported(), reason="fork server needs POSIX /proc")


def settings(**overrides):
    return Settings(_env_file=None, app_env="test", sandbox_engine="local", **overrides)


def run(source, **overrides):
    # A unique comment defeats the result cache, like distinct teams.
    return workbench.execute_workbench_code(settings(**overrides), f"# {time.monotonic_ns()}\n{source}")


def test_pipeline_runs_in_the_fork_server_and_exports_the_cleaned_ledger():
    result = run(
        "import pandas as pd\n"
        "df = pd.read_csv('gringotts_ledger_r1.csv')\n"
        "df = df.drop_duplicates(subset=['tx_code'])\n"
        "print(len(df))\n"
        "df.to_csv('cleaned_ledger.csv', index=False)\n"
    )
    assert result["status"] == "succeeded", result["stderr"]
    assert result["stdout"].strip() == "1022"
    assert [f["filename"] for f in result["exported_files"]] == ["cleaned_ledger.csv"]
    assert result["exported_files"][0]["row_count"] == 1022


def test_errors_match_the_plain_interpreter():
    failure = run("print('before')\nraise ValueError('bad ledger')\n")
    assert failure["status"] == "failed" and failure["error_category"] == "runtime_error"
    assert failure["stdout"] == "before\n"
    assert failure["stderr"].rstrip().endswith("ValueError: bad ledger")
    assert run("print('x'\n")["error_category"] == "syntax_error"
    assert run("import sys\nsys.exit(3)\n")["exit_code"] == 3


def test_timeout_kills_the_whole_process_group():
    marker = f"finquest-orphan-{os.getpid()}-{time.monotonic_ns()}"
    result = run(
        "import os, time\n"
        "if os.fork() == 0:\n"
        f"    os.execvp('sleep', ['sleep', '300', '#{marker}'])\n"
        "while True:\n    pass\n",
        execution_wall_seconds=2,
    )
    assert result["status"] == "timed_out"
    time.sleep(0.3)
    leftovers = [line for line in os.popen("ps -eo args").read().splitlines() if marker in line]
    assert leftovers == []


def test_memory_and_output_limits_are_enforced():
    memory = run("x = bytearray(3 * 1024 ** 3)\n", execution_memory_mb=256)
    assert memory["status"] == "failed" and "MemoryError" in memory["stderr"]
    flood = run("while True:\n    print('spam' * 50)\n")
    assert flood["error_category"] == "output_limit" and flood["output_truncated"] is True


def test_a_dead_zygote_is_replaced_without_failing_runs():
    assert run("print(1)\n")["status"] == "succeeded"
    zygote = FORK_SERVER._proc
    assert zygote is not None
    os.killpg(zygote.pid, signal.SIGKILL)
    zygote.wait(5)
    # The next run must still answer (fallback runner while the zygote restarts).
    assert run("print(2)\n")["stdout"].strip() == "2"
    time.sleep(2.2)
    assert run("print(3)\n")["stdout"].strip() == "3"
    assert FORK_SERVER._proc is not None and FORK_SERVER._proc.pid != zygote.pid


def test_concurrency_follows_the_cpu_quota():
    assert effective_cpu_count() > 0
    assert 2 <= auto_concurrency() <= 32
