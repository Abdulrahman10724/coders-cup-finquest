# Execution boundary — not implemented in phases 1–2
Never evaluate participant Python in FastAPI or an ordinary host subprocess.
Use a durable queue and dedicated sandbox host (e.g. a hardened gVisor or
microVM-backed worker). Enforce no network, no secrets, a read-only dataset,
unprivileged identity, CPU/wall-clock/memory/PID/disk/output limits, concurrency
limits and cleanup. Fail closed when the isolated worker is unavailable.
Run and official Submit must remain distinct and answer keys stay API-private.
