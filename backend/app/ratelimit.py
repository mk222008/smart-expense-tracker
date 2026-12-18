import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status


class FailureLimiter:
    """Blocks a key after too many recent failures (kept in memory)."""

    def __init__(self, max_failures: int, window_seconds: int):
        self.max_failures = max_failures
        self.window = window_seconds
        self._failures: dict[str, deque] = defaultdict(deque)

    def _prune(self, key: str, now: float) -> deque:
        q = self._failures[key]
        while q and now - q[0] > self.window:
            q.popleft()
        return q

    def check(self, key: str) -> None:
        """Raise 429 if this key is currently blocked."""
        now = time.monotonic()
        q = self._prune(key, now)
        if len(q) >= self.max_failures:
            retry = int(self.window - (now - q[0])) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed attempts. Try again in {max(1, retry // 60)} minute(s).",
                headers={"Retry-After": str(retry)},
            )

    def record_failure(self, key: str) -> None:
        self._prune(key, time.monotonic()).append(time.monotonic())

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


WINDOW = 15 * 60
login_by_account = FailureLimiter(max_failures=5, window_seconds=WINDOW)
login_by_ip = FailureLimiter(max_failures=30, window_seconds=WINDOW)