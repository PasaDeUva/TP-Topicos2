from collections import deque
from dataclasses import dataclass
import math
import os
import threading
import time

from fastapi import HTTPException, Request


@dataclass(frozen=True)
class RateLimitConfig:
    enabled: bool
    max_attempts: int
    window_seconds: int


def load_rate_limit_config() -> RateLimitConfig:
    enabled_raw = os.environ.get("AUTH_RATE_LIMIT_ENABLED", "true").strip().lower()
    enabled = enabled_raw != "false"
    try:
        max_attempts = int(os.environ.get("AUTH_RATE_LIMIT_MAX_ATTEMPTS", "10"))
        window_seconds = int(os.environ.get("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60"))
    except ValueError:
        max_attempts = 10
        window_seconds = 60
    return RateLimitConfig(
        enabled=enabled,
        max_attempts=max(1, max_attempts),
        window_seconds=max(1, window_seconds),
    )


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter."""

    def __init__(self, max_buckets: int = 10000) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}
        self._max_buckets = max_buckets

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def _prune_expired(self, cutoff: float) -> None:
        stale_keys = []
        for key, bucket in self._buckets.items():
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if not bucket:
                stale_keys.append(key)
        for key in stale_keys:
            del self._buckets[key]

    def check_and_record(
        self,
        keys: tuple[str, ...],
        *,
        max_attempts: int,
        window_seconds: int,
        now: float | None = None,
    ) -> int | None:
        current = time.monotonic() if now is None else now
        cutoff = current - window_seconds
        with self._lock:
            if len(self._buckets) >= self._max_buckets:
                self._prune_expired(cutoff)
            for key in keys:
                bucket = self._buckets.get(key)
                if bucket is not None:
                    while bucket and bucket[0] <= cutoff:
                        bucket.popleft()
                    if not bucket:
                        del self._buckets[key]
                    elif len(bucket) >= max_attempts:
                        retry_after = math.ceil(window_seconds - (current - bucket[0]))
                        return max(1, retry_after)
            for key in keys:
                bucket = self._buckets.setdefault(key, deque())
                bucket.append(current)
        return None


rate_limiter = SlidingWindowRateLimiter()


def enforce_auth_rate_limit(
    request: Request, action: str, email: str | None = None
) -> None:
    config = load_rate_limit_config()
    if not config.enabled:
        return
    client_ip = request.client.host if request.client and request.client.host else "unknown"
    keys = [f"{action}:ip:{client_ip}"]
    if email is not None and email.strip():
        keys.append(f"{action}:email:{email.strip().lower()}")
    retry_after = rate_limiter.check_and_record(
        tuple(keys),
        max_attempts=config.max_attempts,
        window_seconds=config.window_seconds,
    )
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="rate_limit_exceeded",
            headers={"Retry-After": str(retry_after)},
        )
