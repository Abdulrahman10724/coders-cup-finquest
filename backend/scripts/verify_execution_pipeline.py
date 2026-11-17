"""Run disposable Phase 4B checks through Auth -> API -> PostgreSQL -> worker -> Docker."""
from __future__ import annotations

import argparse
from dataclasses import asdict, dataclass
import json
from pathlib import Path
import secrets
import time
from typing import Any
from uuid import UUID, uuid4

import httpx
import psycopg
from psycopg.rows import dict_row
from supabase import create_client

from app.core.config import Settings
from app.services.storage import storage_client
from scripts.migrate import connection_options


CHALLENGE_ID = "40000000-0000-0000-0000-000000000001"
DATASET_ID = "30000000-0000-0000-0000-000000000001"
TERMINAL = {"succeeded", "failed", "timed_out", "cancelled", "infrastructure_error"}


@dataclass
class Evidence:
    name: str
    job_id: str
    status: str
    error_category: str | None
    exit_code: int | None
    duration_ms: int
    stdout_preview: str
    stderr_preview: str
    output_truncated: bool
    passed: bool


class PipelineVerifier:
    def __init__(self, api_url: str, keep_fixture: bool):
        self.settings = Settings()
        self.api_url = api_url.rstrip("/")
        self.keep_fixture = keep_fixture
        self.admin = storage_client(self.settings)
        self.marker = uuid4().hex[:12]
        self.email = f"phase4b-{self.marker}@example.com"
        self.password = secrets.token_urlsafe(24)
        self.team_id = uuid4()
        self.user_id: str | None = None
        self.client: httpx.Client | None = None
        self.job_ids: list[str] = []

    def setup(self) -> None:
        created = self.admin.auth.admin.create_user({
            "email": self.email, "password": self.password, "email_confirm": True,
            "user_metadata": {"display_name": "Phase 4B Verifier"},
        })
        if not created.user:
            raise RuntimeError("Supabase Auth did not create the disposable verifier.")
        self.user_id = str(created.user.id)
        with psycopg.connect(**connection_options(self.settings)) as connection:
            connection.execute(
                "insert into public.teams(id,name,status) values(%s,%s,'active')",
                (self.team_id, f"PHASE4B-VERIFY-{self.marker}"),
            )
            connection.execute(
                "insert into public.profiles(user_id,display_name) values(%s,%s)",
                (self.user_id, "Phase 4B Verifier"),
            )
            connection.execute(
                "insert into public.team_members(team_id,user_id,role) values(%s,%s,'captain')",
                (self.team_id, self.user_id),
            )
        public = create_client(
            str(self.settings.supabase_url).rstrip("/"),
            self.settings.supabase_anon_key.get_secret_value(),
        )
        session = public.auth.sign_in_with_password({"email": self.email, "password": self.password}).session
        if not session:
            raise RuntimeError("The disposable verifier could not authenticate.")
        self.client = httpx.Client(
            base_url=self.api_url,
            headers={"Authorization": f"Bearer {session.access_token}"},
            timeout=30,
        )

    def run_job(
        self, name: str, source: str, *, dataset_ids: list[str] | None = None,
        cancel: bool = False, timeout: float = 90,
    ) -> tuple[dict[str, Any], dict[str, Any]]:
        assert self.client
        response = self.client.post("/executions", json={
            "challenge_id": CHALLENGE_ID, "language": "python", "source_code": source,
            "dataset_ids": dataset_ids or [],
        })
        response.raise_for_status()
        record = response.json()
        job_id = record["execution_id"]
        self.job_ids.append(job_id)
        deadline = time.monotonic() + timeout
        cancellation_sent = False
        while time.monotonic() < deadline:
            status_response = self.client.get(f"/executions/{job_id}")
            status_response.raise_for_status()
            record = status_response.json()
            if cancel and record["status"] in {"preparing", "running"} and not cancellation_sent:
                cancelled = self.client.post(f"/executions/{job_id}/cancel")
                cancelled.raise_for_status()
                cancellation_sent = True
            if record["status"] in TERMINAL:
                break
            time.sleep(0.4)
        else:
            raise RuntimeError(f"{name} did not reach a terminal state within {timeout:.0f}s")
        result_response = self.client.get(f"/executions/{job_id}/result")
        result_response.raise_for_status()
        return record, result_response.json()

    def evidence(self, name: str, record: dict[str, Any], result: dict[str, Any], passed: bool) -> Evidence:
        return Evidence(
            name=name, job_id=record["execution_id"], status=record["status"],
            error_category=result.get("error_category"), exit_code=result.get("exit_code"),
            duration_ms=result["duration_ms"], stdout_preview=result["stdout"][:240],
            stderr_preview=result["stderr"][:240], output_truncated=result["output_truncated"], passed=passed,
        )

    def run(self) -> dict[str, Any]:
        assert self.client
        readiness = self.client.get("/executions/readiness")
        readiness.raise_for_status()
        ready = readiness.json()
        if not ready["available"]:
            raise RuntimeError("No ready Docker execution worker is registered.")

        cases = [
            ("A — Basic Python", "print('Hello Gringotts')\nprint(10 + 20)", [], lambda r, x: r["status"] == "succeeded" and x["stdout"] == "Hello Gringotts\n30\n"),
            ("B — Loops", "for i in range(1, 6):\n    print(i * i)", [], lambda r, x: r["status"] == "succeeded" and x["stdout"] == "1\n4\n9\n16\n25\n"),
            ("C — NumPy", "import numpy as np\nnumbers=np.array([100,200,300,400])\nprint(np.mean(numbers))", [], lambda r, x: r["status"] == "succeeded" and x["stdout"].strip() == "250.0"),
            ("D — Pandas", "import pandas as pd\ndf=pd.DataFrame({'account':['A','B','C'],'amount':[100,200,300]})\nprint(df['amount'].sum())", [], lambda r, x: r["status"] == "succeeded" and x["stdout"].strip() == "600"),
            ("E — Syntax error", "print('Hello'", [], lambda r, x: r["status"] == "failed" and x["error_category"] == "syntax_error" and "SyntaxError" in x["stderr"]),
            ("F — Runtime error", "result=10/0\nprint(result)", [], lambda r, x: r["status"] == "failed" and x["error_category"] == "runtime_error" and "ZeroDivisionError" in x["stderr"]),
            ("G — Timeout", "while True:\n    pass", [], lambda r, x: r["status"] == "timed_out" and x["error_category"] == "timeout"),
            ("H — Output limit", "for i in range(1000000):\n    print('Gringotts execution test')", [], lambda r, x: r["status"] == "failed" and x["error_category"] == "output_limit" and x["output_truncated"]),
            ("I — Authorized dataset", "import pandas as pd\ndf=pd.read_csv('/datasets/dataset_1.csv')\nprint(f'rows={len(df)} columns={len(df.columns)}')\nprint(','.join(df.columns[:3]))", [DATASET_ID], lambda r, x: r["status"] == "succeeded" and "rows=" in x["stdout"] and r["datasets"][0]["path"] == "/datasets/dataset_1.csv"),
            ("J — Filesystem isolation", "from pathlib import Path\nprint('isolated' if not Path('/app').exists() and not Path('/host').exists() else 'exposed')", [], lambda r, x: r["status"] == "succeeded" and x["stdout"].strip() == "isolated"),
            ("K — Network isolation", "import socket\nsocket.setdefaulttimeout(1)\ntry:\n socket.create_connection(('1.1.1.1',53)); print('network-open')\nexcept OSError:\n print('network-blocked')", [], lambda r, x: r["status"] == "succeeded" and x["stdout"].strip() == "network-blocked"),
        ]
        evidence: list[Evidence] = []
        for name, source, datasets, assertion in cases:
            record, result = self.run_job(name, source, dataset_ids=datasets)
            evidence.append(self.evidence(name, record, result, bool(assertion(record, result))))

        record, result = self.run_job(
            "L — Cancellation", "import time\nfor _ in range(120):\n    time.sleep(1)", cancel=True,
        )
        evidence.append(self.evidence(
            "L — Cancellation", record, result,
            record["status"] == "cancelled" and result["error_category"] == "cancelled",
        ))

        artifact_record, artifact_result = self.run_job(
            "Generated artifact",
            "from pathlib import Path\nPath('/outputs/summary.txt').write_text('verified artifact')\nprint('artifact-ready')",
        )
        artifact_ok = artifact_record["status"] == "succeeded" and len(artifact_result["artifacts"]) == 1
        if artifact_ok:
            artifact = artifact_result["artifacts"][0]
            link = self.client.post(
                f"/executions/{artifact_record['execution_id']}/artifacts/{artifact['id']}/download-url"
            )
            artifact_ok = link.status_code == 200 and link.json()["filename"] == "summary.txt"
        evidence.append(self.evidence("Generated artifact", artifact_record, artifact_result, artifact_ok))

        draft_code = "print('draft remains separate')"
        saved = self.client.put(f"/submissions/{CHALLENGE_ID}/draft", json={
            "structured_answer": {"summary": "Phase 4B verifier"}, "code": draft_code,
            "expected_revision": None,
        })
        saved.raise_for_status()
        submissions = self.client.get("/submissions")
        submissions.raise_for_status()
        submission_state = submissions.json()
        draft_verified = any(item.get("code") == draft_code for item in submission_state["drafts"])
        no_final_submission = not submission_state["submissions"]

        worker = self.client.get("/executions/readiness")
        worker.raise_for_status()
        return {
            "runtime": ready["runtime_identifier"],
            "worker_ready_before": ready["available"],
            "worker_ready_after": worker.json()["available"],
            "cases": [asdict(item) for item in evidence],
            "draft_saved": draft_verified,
            "execution_did_not_finalize": no_final_submission,
            "all_passed": all(item.passed for item in evidence) and draft_verified and no_final_submission,
        }

    def cleanup(self) -> None:
        if self.client:
            self.client.close()
        if self.keep_fixture:
            return
        storage_paths: list[str] = []
        try:
            with psycopg.connect(**connection_options(self.settings), row_factory=dict_row) as connection:
                storage_paths = [row["storage_path"] for row in connection.execute(
                    "select storage_path from public.execution_artifacts where team_id=%s", (self.team_id,),
                ).fetchall()]
                connection.execute("delete from public.execution_jobs where team_id=%s", (self.team_id,))
                connection.execute("delete from public.submission_drafts where team_id=%s", (self.team_id,))
                connection.execute("delete from public.submissions where team_id=%s", (self.team_id,))
                connection.execute("delete from public.team_members where team_id=%s", (self.team_id,))
                if self.user_id:
                    connection.execute("delete from public.profiles where user_id=%s", (self.user_id,))
                connection.execute("delete from public.teams where id=%s", (self.team_id,))
            if storage_paths:
                self.admin.storage.from_("finquest-execution-artifacts").remove(storage_paths)
        finally:
            if self.user_id:
                try:
                    self.admin.auth.admin.delete_user(self.user_id)
                except Exception:
                    pass


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api-url", default="http://127.0.0.1:8000/api/v1")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--keep-fixture", action="store_true")
    args = parser.parse_args()
    verifier = PipelineVerifier(args.api_url, args.keep_fixture)
    report: dict[str, Any]
    try:
        verifier.setup()
        report = verifier.run()
    except Exception as exc:
        report = {"all_passed": False, "error": f"{type(exc).__name__}: {exc}"}
    finally:
        verifier.cleanup()
    serialized = json.dumps(report, indent=2, ensure_ascii=False)
    if args.output:
        args.output.write_text(serialized + "\n", encoding="utf-8")
    print(serialized)
    return 0 if report.get("all_passed") else 1


if __name__ == "__main__":
    raise SystemExit(main())
