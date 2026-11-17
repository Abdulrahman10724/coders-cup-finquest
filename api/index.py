"""Vercel Python serverless entrypoint for the FinQuest FastAPI backend.

Vercel routes every ``/api/v1/*`` request here (see ``vercel.json``). The ASGI
``app`` below sees the original path, so FastAPI's ``/api/v1`` router matches
unchanged.
"""

import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[1] / "backend"
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))

from app.main import app  # noqa: E402

__all__ = ["app"]
