from collections.abc import Iterator
import logging
import queue
import threading
import time

import psycopg
from fastapi import Depends, HTTPException
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)


class DatabasePool:
    """Thread-safe connection pool with connection reuse and health checks."""

    def __init__(self, max_size: int = 15, max_lifetime: float = 300.0):
        self.max_size = max_size
        self.max_lifetime = max_lifetime
        self._pool: queue.LifoQueue[tuple[psycopg.Connection, float]] = queue.LifoQueue(maxsize=max_size)
        self._lock = threading.Lock()
        self._total = 0

    def get_connection(self, options: dict) -> psycopg.Connection:
        while not self._pool.empty():
            try:
                conn, created_at = self._pool.get_nowait()
            except queue.Empty:
                break

            if time.time() - created_at > self.max_lifetime or conn.closed:
                try:
                    conn.close()
                except Exception:
                    pass
                with self._lock:
                    self._total = max(0, self._total - 1)
                continue

            try:
                conn.execute("SELECT 1")
                return conn
            except Exception:
                try:
                    conn.close()
                except Exception:
                    pass
                with self._lock:
                    self._total = max(0, self._total - 1)
                continue

        with self._lock:
            self._total += 1
        try:
            return psycopg.connect(**options, row_factory=dict_row)
        except Exception:
            with self._lock:
                self._total = max(0, self._total - 1)
            raise

    def release_connection(self, conn: psycopg.Connection, error: bool = False):
        if error or conn.closed:
            try:
                conn.close()
            except Exception:
                pass
            with self._lock:
                self._total = max(0, self._total - 1)
            return

        try:
            conn.rollback()
            self._pool.put_nowait((conn, time.time()))
        except (queue.Full, Exception):
            try:
                conn.close()
            except Exception:
                pass
            with self._lock:
                self._total = max(0, self._total - 1)


_pool = DatabasePool(max_size=15, max_lifetime=300.0)


def get_database(settings: Settings = Depends(get_settings)) -> Iterator[psycopg.Connection]:
    """Yield one request-scoped transaction; mutations commit only on success."""
    if not settings.database_url:
        raise HTTPException(503, "Database connection is not configured.")
    options = conninfo_to_dict(settings.database_url.get_secret_value())
    options.update(
        sslmode=options.get("sslmode", "require"),
        connect_timeout=15,
        application_name="finquest-api",
        options="-c statement_timeout=30000 -c lock_timeout=5000",
    )
    db_error = False
    connection: psycopg.Connection | None = None
    try:
        connection = _pool.get_connection(options)
        yield connection
        try:
            connection.commit()
        except psycopg.Error:
            pass
    except psycopg.Error as exc:
        db_error = True
        logger.error("Database connection/query error: %s", exc)
        raise HTTPException(503, "Competition data is temporarily unavailable.") from exc
    except Exception:
        # Business logic exception (e.g. HTTPException 401/403/404)
        if connection is not None and not connection.closed:
            try:
                connection.rollback()
            except Exception:
                db_error = True
        raise
    finally:
        if connection is not None:
            _pool.release_connection(connection, error=db_error)
