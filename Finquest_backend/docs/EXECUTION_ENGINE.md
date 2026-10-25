# FinQuest secure execution engine

**Phase:** 4 Steps A and B
**Runtime:** `python-3.12.8-numpy-2.1.3-pandas-2.2.3-v1`  
**Deployment status:** all five migrations are applied to hosted Supabase and the Phase 4B API/UI integration is implemented. The first authenticated queue-to-worker probe failed during sandbox startup, so successful real Docker isolation is not yet demonstrated.

## Architecture

`POST /api/v1/executions` validates the authenticated participant, active team,
published challenge, open-round timing, selected dataset, source size, language,
and team concurrency. It stores a `queued` job and returns HTTP 202. FastAPI never
imports or executes the submitted source.

An independent worker claims one row transactionally with `FOR UPDATE SKIP LOCKED`.
A database partial unique index enforces one `queued`, `preparing`, or `running` job
per team across API and worker processes. Claims carry a worker ID, random fencing
token, heartbeat, and expiring lease. The worker stages only trusted dataset rows,
launches a named container, captures bounded output, validates generated files, and
persists one immutable result.

Claiming is serialized briefly by an advisory transaction lock and refuses new work
when the configured cross-worker active-job ceiling is reached (four by default).

PostgreSQL is the durable queue. Redis, Celery, and a second broker are not required.
The existing `evaluation_jobs` table remains reserved for scoring finalized
submissions; an interactive execution is a separate lifecycle and may exist before a
submission.

## State machine

Allowed transitions are enforced by a database trigger:

```text
queued -> preparing -> running -> succeeded
   |          |          |-----> failed
   |          |          |-----> timed_out
   |          |          |-----> cancelled
   |          |          `-----> infrastructure_error
   |          |----------------> cancelled | infrastructure_error
   `---------------------------> cancelled
```

Terminal jobs and result/artifact rows are immutable. There is no automatic retry.
An expired lease is recovered only after the deterministic container name has been
confirmed absent or forcibly removed. If cleanup cannot be verified, the job remains
leased for later recovery and the worker stops; a replacement sandbox is never started.

## Sandbox boundary

The initial driver is hardened Docker Engine on a dedicated Linux worker:

- no network connectivity (`--network none`);
- read-only container root filesystem;
- all Linux capabilities dropped and `no-new-privileges` enabled;
- unprivileged UID/GID 65532;
- private PID and IPC namespaces with a 32-process limit;
- 1 CPU, 512 MB memory and equal memory/swap ceiling;
- 20-second wall timeout;
- 64 MB `noexec,nosuid,nodev` temporary filesystem;
- read-only `/workspace` and `/datasets` mounts;
- one size-capped 10 MB `noexec,nosuid,nodev` `/outputs` tmpfs, copied out only after a successful exit;
- no application directory, Docker socket, host secrets, database credentials, or
  Supabase keys in the container environment;
- Docker's default seccomp profile, or an explicitly configured audited profile;
- optional `runsc` runtime for gVisor.

The Docker CLI is used only as a control plane. Participant Python is never launched
as a host subprocess. If Docker, the pinned image, or cleanup verification is
unavailable, the worker fails closed.

Docker namespaces/cgroups plus the listed hardening controls provide the baseline
isolation implementation. Before a hostile public multi-team event, deploy on a
dedicated Linux worker and validate gVisor (`SANDBOX_DOCKER_RUNTIME=runsc`) or a
Firecracker-based runner. Default Docker alone is not presented as equivalent to a
microVM boundary.

## Pinned runtime

Build the independent image from `sandbox/python-runtime`:

```powershell
docker build --pull --tag finquest-python-runtime:3.12.8-v1 sandbox/python-runtime
docker image inspect finquest-python-runtime:3.12.8-v1
```

The image pins Python 3.12.8, NumPy 2.1.3, Pandas 2.2.3, and openpyxl 3.1.5.
Participant package installation is unsupported. Production image promotion should
also record and deploy the built image digest.

## Configuration and startup

The API and worker need `DATABASE_URL`. Dataset/artifact operations additionally need
`SUPABASE_URL` and `SUPABASE_SECRET_KEY`. These values belong to the worker process;
the sandbox receives only `HOME`, `PYTHONHASHSEED`, and `MPLCONFIGDIR`.

Apply the migration only to an approved target:

```powershell
.venv\Scripts\python.exe -m scripts.migrate --check
.venv\Scripts\python.exe -m scripts.migrate --apply
```

Start API and worker separately:

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
.venv\Scripts\python.exe -m scripts.execution_worker
```

For an operational probe that handles at most one queued job:

```powershell
.venv\Scripts\python.exe -m scripts.execution_worker --once --worker-id local-probe
```

`GET /api/v1/health` remains process-only. Authenticated
`GET /api/v1/executions/readiness` reports workers seen as ready within 20 seconds.

## API

| Method | Path | Behavior |
|---|---|---|
| `POST` | `/api/v1/executions` | Validates and queues Python; returns 202 |
| `GET` | `/api/v1/executions` | Team-only history; `limit`, `offset`, optional `challenge_id` |
| `GET` | `/api/v1/executions/readiness` | Separate worker/sandbox readiness |
| `GET` | `/api/v1/executions/{id}` | Authoritative status and timestamps |
| `GET` | `/api/v1/executions/{id}/result` | Terminal output, exit, duration, limits and artifacts; 409 while active |
| `POST` | `/api/v1/executions/{id}/cancel` | Atomic queued cancellation or running cancellation request |
| `POST` | `/api/v1/executions/{id}/artifacts/{artifact_id}/download-url` | Team-authorized short-lived private artifact URL |

The client submits dataset UUIDs. The API accepts only the released dataset bound to
the challenge. The response maps each accepted dataset to `/datasets/dataset_N.ext`.
The worker resolves the server-owned Storage path, streams a signed object into its
private staging directory, enforces the metadata size, verifies SHA-256 when present,
and mounts the directory read-only. Cache sharing is not implemented in this step.

## Output and artifacts

Combined stdout/stderr is continuously capped at 100 KB by default; the sandbox is
terminated when the cap is crossed. ANSI terminal escape sequences and unsafe control characters are stripped before persistence.
Exit 0 is success; syntax errors, runtime exceptions, OOM termination, timeout,
cancellation, sandbox startup, dataset staging, and worker interruption have distinct
categories. Resource metadata reports enforced limits and wall duration; it does not
claim exact CPU accounting.

The sandbox may create up to five regular, non-symlink CSV, JSON, or text files under
`/outputs`, totaling at most 10 MB. Valid files are hashed and stored in the private
`finquest-execution-artifacts` bucket. Metadata is returned with the result. The
participant may request a short-lived signed URL only after the API confirms ownership
of both the execution and artifact.

## Verification and limitations

Run:

```powershell
.venv\Scripts\python.exe -m pytest -q
cd ..\Finquest_Frontend\frontend
npm.cmd run test:db
```

After starting the current API and worker in separate terminals, run the hosted
authenticated pipeline and browser probes:

```powershell
.venv\Scripts\python.exe -m scripts.verify_execution_pipeline
.venv\Scripts\python.exe -m scripts.verify_phase4b_browser
```

The pipeline probe creates a disposable Supabase Auth participant/team, exercises
success and failure cases through the real API, PostgreSQL queue, worker and Docker
sandbox, verifies draft separation, and removes its fixture. The browser probe runs
the corresponding participant journey without printing credentials.

The Python suite includes API/repository rules, fail-closed sandbox behavior, command
hardening, bounded output, and conditional real-container probes. Real-container tests
skip unless Docker and the pinned image are present. The embedded PostgreSQL harness
tests migrations, RLS, team isolation, one-active-job enforcement, transition guards,
and immutable terminal results.

Current limitations:

- Docker Desktop and the pinned image were available to the normal user session, and
  a worker previously reported ready. The first authenticated execution reached the
  worker but failed during sandbox startup. The last observed worker was stale and
  unavailable; restart the API/worker with current code and use the safe diagnostic
  category before retrying the verification scripts.
- Successful Python, Pandas/NumPy, network isolation, timeout, output limit,
  cancellation, artifact download, and browser execution have not yet passed the
  real end-to-end probe on this workstation.
- No immutable dataset cache exists; each run stages authorized objects independently.
- Docker default seccomp is used unless an audited profile is configured.
- No Prometheus exporter is included; structured JSON worker logs and readiness rows
  provide the initial operational surface.
