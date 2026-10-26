# Phase 4B Stability and UX Fix Report

**Updated:** 2026-10-26  
**Verdict:** PARTIAL — local regression checks pass; real Docker lifecycle verification remains blocked by a repeated worker-side control-operation failure.

## Root causes and implemented fixes

| Area | Finding | Fix |
|---|---|---|
| Execution latency | The worker performed a second Docker image inspection for every run, and the browser waited 900 ms while queued and 500 ms while running before another status request. | The image is now checked once at worker startup; frontend status intervals are 400 ms queued and 250 ms preparing/running. Worker results persist queue, preparation, dataset staging, sandbox lifecycle, artifact, and total timings. |
| Docker lifecycle failure | A container was observed exiting with code 0, while manual `docker cp` and `docker rm` completed successfully. The worker swallowed the specific control-operation failure and displayed only `sandbox_unavailable`. | Docker control failures now identify the safe operation that timed out/could not start; no host paths or secrets are logged. The next worker retry will identify the exact operation. |
| Python errors | The API already preserves captured stderr for non-zero Python exits, but the console remained on Output after a failed execution. | The Errors tab automatically opens for a terminal failed/timed-out/cancelled/infrastructure result with stderr or an error category; history opens failed entries on Errors. |
| Timeout UX | Timeout category and hard kill existed, but the console did not automatically focus the relevant error/result view. | Failed terminal results now focus Errors. Existing timeout text remains distinct from Python tracebacks and exposes configured limits in Execution details. |
| Draft persistence | Only manual Save Draft was available; refresh/log-out could lose code. | The Round 1 editor now waits for the authorized draft to load, then debounces authenticated saves by 1 second. It uses the existing challenge/team draft plus optimistic revision. Conflict preserves local content and offers an explicit reload action. |
| Editor readability | Monaco used 13 px and the console used 10 px text. | Monaco is 16 px / 25 px line height. Console body is 14 px / 1.6, with 13 px detail JSON and non-wrapping scrollable code output. |

## Real-environment evidence

- Docker Desktop is running and the pinned `finquest-python-runtime:3.12.8-v1` image is present.
- A hardened direct Docker smoke command completed and printed `30`.
- A worker claimed a real job, obtained the authorized Supabase dataset URL, and started its container.
- The observed container exited with code `0`; manual copy from `/outputs` took 248 ms and manual container removal succeeded.
- The worker nevertheless subsequently emitted `sandbox_unavailable`. This is an operational defect, not evidence of successful end-to-end execution.

## Measurements

The worker now records these fields at `resource_usage.timing_ms` for every completed job:

- `queue_wait`
- `worker_preparation`
- `dataset_staging`
- `sandbox_lifecycle`
- `artifact_collection` when applicable
- `worker_total`

No 20-run p50/p95 result is claimed. It must be recorded only after the worker completes real jobs consistently. The previous observed 7–10 second UI latency cannot yet be split reliably because the worker lifecycle fails after execution.

## Error and timeout verification status

- SyntaxError, runtime traceback, timeout, output-limit, artifact, and post-timeout follow-up job browser verification are **pending** the real worker lifecycle fix.
- The backend preserves `stderr` for normal non-zero Python exits and distinguishes Python failures from timeout/output/memory/infrastructure categories.
- The frontend automatically selects Errors for terminal errors and preserves history retrieval behavior.

## Draft persistence design

The authorized backend `PUT /submissions/{challenge_id}/draft` endpoint remains the only durable source. Autosave never runs Python, finalizes a submission, or uploads evidence. The workspace does not save before the existing draft has loaded, and sends the current server revision. A 409 conflict leaves local code intact and requires an explicit participant choice to reload the newer team draft.

## Checks completed

- Frontend TypeScript: passed.
- Frontend Vitest: 22 passed across 7 files.
- Frontend production build: passed.
- Backend pytest: 47 passed, 5 skipped, 1 external dependency warning.
- Focused Docker diagnostic test: passed.

## Remaining verification and risks

1. Restart API and worker with this revision, run one trivial browser job, and capture the new safe Docker operation diagnostic if it fails.
2. Once a single job completes, execute 20 sequential trivial no-dataset jobs and record p50/p95 from persisted timings.
3. Run real browser checks for SyntaxError, ZeroDivisionError, KeyError, infinite loop, output flood, cleanup, and a normal follow-up job.
4. Verify refresh, logout/login, cross-browser restoration, and conflict flow against hosted Supabase.
5. Do not commit a PASS verdict or claim the 1–3 second target until those real checks pass.
