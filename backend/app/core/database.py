from collections.abc import Iterator
from queue import Empty, Full, LifoQueue
import threading

import psycopg
from fastapi import Depends, HTTPException
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row

from app.core.config import Settings, get_settings

try:
    from psycopg_pool import ConnectionPool as _PsycopgPool  # type: ignore[import-not-found]
except Exception:  # pragma: no cover - graceful zero-dependency fallback
    _PsycopgPool = None


class _LifoConnectionPool:
    """Zero-dependency thread-safe LIFO pool when psycopg_pool is not installed."""

    def __init__(self, options: dict, max_size: int = 32):
        self._options = options
        self._idle: LifoQueue[psycopg.Connection] = LifoQueue(maxsize=max_size)
        self._slots = threading.BoundedSemaphore(max_size)

    def _new_connection(self) -> psycopg.Connection:
        return psycopg.connect(**self._options, row_factory=dict_row, autocommit=False)

    def acquire(self) -> psycopg.Connection:
        if not self._slots.acquire(timeout=25.0):
            raise psycopg.OperationalError("Database connection pool exhausted; timed out waiting for a slot.")
        try:
            while True:
                try:
                    conn = self._idle.get_nowait()
                except Empty:
                    return self._new_connection()
                if conn.closed or conn.broken:
                    try:
                        conn.close()
                    except Exception:
                        pass
                    continue
                try:
                    conn.rollback()
                    return conn
                except psycopg.Error:
                    try:
                        conn.close()
                    except Exception:
                        pass
        except BaseException:
            self._slots.release()
            raise

    def release(self, conn: psycopg.Connection) -> None:
        try:
            if conn.closed or conn.broken:
                return
            try:
                conn.rollback()
                self._idle.put_nowait(conn)
            except (psycopg.Error, Full):
                try:
                    conn.close()
                except Exception:
                    pass
        finally:
            try:
                self._slots.release()
            except ValueError:
                pass


_pool_lock = threading.Lock()
_pools: dict[tuple, object] = {}


TRANSACTION_POOLER_PORT = "6543"


def _uses_transaction_pooler(options: dict, disable_prepared: bool | None) -> bool:
    if disable_prepared is not None:
        return disable_prepared
    return str(options.get("port", "")) == TRANSACTION_POOLER_PORT


def _connection_options(dsn: str, disable_prepared: bool | None = None) -> dict:
    options = conninfo_to_dict(dsn)
    transaction_pooler = _uses_transaction_pooler(options, disable_prepared)
    options.update(
        sslmode=options.get("sslmode", "require"),
        connect_timeout=25 if not transaction_pooler else 10,
        keepalives=1,
        keepalives_idle=30,
        keepalives_interval=10,
        keepalives_count=3,
        application_name="finquest-api",
    )
    if transaction_pooler:
        # Supabase's transaction pooler (Supavisor, port 6543) hands each transaction to
        # any backend connection: server-side prepared statements and session startup
        # options do not survive, so disable the first and skip the second.
        options["prepare_threshold"] = None
    else:
        options["options"] = "-c statement_timeout=30000 -c lock_timeout=5000"
    return options


def _get_pool(dsn: str, max_size: int, min_size: int = 2, disable_prepared: bool | None = None):
    key = (dsn, max_size, min_size, disable_prepared)
    existing = _pools.get(key)
    if existing is not None:
        return existing
    with _pool_lock:
        existing = _pools.get(key)
        if existing is not None:
            return existing
        options = _connection_options(dsn, disable_prepared)
        if _PsycopgPool is not None:
            pool = _PsycopgPool(
                kwargs={**options, "row_factory": dict_row},
                min_size=min(min_size, max_size),
                max_size=max_size,
                max_idle=300.0,
                timeout=25.0,
                open=True,
            )
        else:
            pool = _LifoConnectionPool(options, max_size=max_size)
        _pools[key] = pool
        return pool


def get_database(settings: Settings = Depends(get_settings)) -> Iterator[psycopg.Connection]:
    """Yield one pooled request-scoped transaction; mutations commit only on success."""
    if not settings.database_url:
        raise HTTPException(503, "Database connection is not configured.")
    dsn = settings.database_url.get_secret_value()
    try:
        pool = _get_pool(
            dsn,
            settings.db_pool_max_size,
            settings.db_pool_min_size,
            settings.db_disable_prepared_statements,
        )
        if _PsycopgPool is not None and isinstance(pool, _PsycopgPool):
            with pool.connection() as connection:
                try:
                    yield connection
                    connection.commit()
                except Exception:
                    connection.rollback()
                    raise
        else:
            lifo_pool: _LifoConnectionPool = pool  # type: ignore[assignment]
            connection = lifo_pool.acquire()
            try:
                yield connection
                connection.commit()
            except Exception:
                if not connection.closed and not connection.broken:
                    connection.rollback()
                raise
            finally:
                lifo_pool.release(connection)
    except psycopg.Error as exc:
        # Surface the driver error in server logs; clients still get a stable 503.
        import logging

        logging.getLogger("finquest.db").exception(
            "Competition DB request failed: %s", exc
        )
        raise HTTPException(503, "Competition data is temporarily unavailable.") from exc
