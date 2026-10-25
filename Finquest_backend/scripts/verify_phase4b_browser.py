"""Run the authenticated Playwright journey with a disposable hosted Auth fixture."""
from __future__ import annotations

import os
from pathlib import Path
import subprocess

from scripts.verify_execution_pipeline import PipelineVerifier


ROOT = Path(__file__).resolve().parents[2]
FRONTEND = ROOT / "Finquest_Frontend" / "frontend"


def main() -> int:
    verifier = PipelineVerifier("http://127.0.0.1:8000/api/v1", keep_fixture=False)
    try:
        verifier.setup()
        assert verifier.client
        readiness = verifier.client.get("/executions/readiness")
        readiness.raise_for_status()
        if not readiness.json()["available"]:
            print("Browser verification stopped: no ready Docker worker is registered.")
            return 1
        environment = os.environ.copy()
        environment.update(FINQUEST_E2E_EMAIL=verifier.email, FINQUEST_E2E_PASSWORD=verifier.password)
        completed = subprocess.run(
            ["npm.cmd", "run", "test:e2e"], cwd=FRONTEND, env=environment,
            stdin=subprocess.DEVNULL, check=False,
        )
        return completed.returncode
    finally:
        verifier.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
