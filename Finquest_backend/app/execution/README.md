# Execution boundary

FastAPI validates and queues participant code in PostgreSQL. Only the independent
worker in `scripts/execution_worker.py` may launch it, and the worker only launches
the pinned container image through `DockerSandbox`. There is no host-Python fallback.

The state machine, queue leases, dataset staging, sandbox controls, cancellation,
artifact policy, deployment commands, and verification boundary are documented in
`docs/EXECUTION_ENGINE.md`.
