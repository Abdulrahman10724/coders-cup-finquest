from collections.abc import Iterator
import logging

import psycopg
from fastapi import Depends, HTTPException
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)


def get_database(settings: Settings = Depends(get_settings)) -> Iterator[psycopg.Connection]:
    """Yield one request-scoped transaction; mutations commit only on success."""
    if not settings.database_url:
        raise HTTPException(503, "Database connection is not configured.")
    options = conninfo_to_dict(settings.database_url.get_secret_value())
    options.update(
        sslmode=options.get("sslmode", "require"), connect_timeout=15,
        application_name="finquest-api",
        options="-c statement_timeout=30000 -c lock_timeout=5000",
    )
    try:
        with psycopg.connect(**options, row_factory=dict_row) as connection:
            yield connection
    except psycopg.Error as exc:
        logger.error("Database connection/query error: %s", exc)
        raise HTTPException(503, "Competition data is temporarily unavailable.") from exc
