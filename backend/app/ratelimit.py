"""Sliding-window limits kept in memory. Enough for one server; resets on restart."""

import threading
import time
from collections import deque

from fastapi import HTTPException, Request

WINDOW_SECONDS = 60
REQUESTS_PER_USER = 300
WRITES_PER_USER = 60
# Generous, because a whole hostel may share one public address.
SIGN_INS_PER_ADDRESS = 60


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def require(self, key: str, limit: int) -> None:
        now = time.monotonic()
        with self._lock:
            if len(self._hits) > 10_000:
                self._hits = {
                    k: v for k, v in self._hits.items() if v and now - v[-1] < WINDOW_SECONDS
                }
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= WINDOW_SECONDS:
                hits.popleft()
            if len(hits) >= limit:
                wait = int(WINDOW_SECONDS - (now - hits[0])) + 1
                raise HTTPException(
                    429,
                    "Too many requests. Wait a minute and try again.",
                    headers={"Retry-After": str(wait)},
                )
            hits.append(now)


def limit_sign_in(request: Request) -> None:
    # Behind a host's proxy the first forwarded address is the visitor. It can be
    # faked, so this only slows casual abuse; sign-in itself is verified by Google.
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    address = forwarded or (request.client.host if request.client else "unknown")
    request.app.state.limiter.require(f"ip:{address[:64]}", SIGN_INS_PER_ADDRESS)
