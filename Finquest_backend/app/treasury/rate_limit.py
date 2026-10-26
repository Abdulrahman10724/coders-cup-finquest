from collections import defaultdict, deque
from threading import Lock
import time

from fastapi import HTTPException


class ProcessRateLimiter:
    """Bound expensive calls per API process; deployment gateway remains the outer limit."""

    def __init__(self, limit: int = 30, window_seconds: int = 60):
        self.limit = limit
        self.window_seconds = window_seconds
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            events = self._events[key]
            while events and events[0] <= now - self.window_seconds:
                events.popleft()
            if len(events) >= self.limit:
                raise HTTPException(429, "Too many investigation requests. Try again shortly.")
            events.append(now)
            if len(self._events) > 10000:
                for candidate in list(self._events):
                    if not self._events[candidate] or self._events[candidate][-1] <= now - self.window_seconds:
                        self._events.pop(candidate, None)


expensive_operations = ProcessRateLimiter()
