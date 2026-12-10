import hashlib
import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date

import redis.asyncio as redis_async
from redis.exceptions import RedisError

from app.config import settings

logger = logging.getLogger(__name__)

VERSION_KEY = "eventos:catalogo:version"
KEY_PREFIX = "eventos:catalogo"
MAX_TTL_SECONDS = 60

_READ_SCRIPT = """
local version = redis.call("GET", KEYS[1])
if not version then
  version = "0"
end
local key = ARGV[1] .. ":v" .. version .. ":" .. ARGV[2]
return {version, redis.call("GET", key)}
"""

_PUBLISH_SCRIPT = """
local current = redis.call("GET", KEYS[1])
if not current then
  current = "0"
end
if current ~= ARGV[1] then
  return 0
end
redis.call("PSETEX", KEYS[2], tonumber(ARGV[2]), ARGV[3])
return 1
"""


@dataclass(frozen=True)
class CacheLookup:
    version: str
    payload: str | None
    started_at: float


def build_catalogo_cache_key(
    ciudad_norm: str | None,
    provincia_norm: str | None,
    fecha_desde: date | None,
    fecha_hasta: date | None,
    pagina: int,
    tamano_efectivo: int,
) -> str:
    raw = json.dumps(
        {
            "ciudad": ciudad_norm,
            "provincia": provincia_norm,
            "fecha_desde": fecha_desde.isoformat() if fecha_desde else None,
            "fecha_hasta": fecha_hasta.isoformat() if fecha_hasta else None,
            "pagina": pagina,
            "tamano": tamano_efectivo,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class CatalogoCache:
    """Cache-aside con versionado atómico para evitar repoblar lecturas obsoletas."""

    def __init__(
        self,
        client,
        ttl_seconds: int = MAX_TTL_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._client = client
        self._ttl_ms = max(0, min(ttl_seconds, MAX_TTL_SECONDS)) * 1000
        self._clock = clock

    async def begin_read(self, params_hash: str) -> CacheLookup | None:
        if self._client is None or self._ttl_ms <= 0:
            return None
        started_at = self._clock()
        try:
            version_raw, payload_raw = await self._client.eval(
                _READ_SCRIPT, 1, VERSION_KEY, KEY_PREFIX, params_hash
            )
            version = (
                version_raw.decode("utf-8")
                if isinstance(version_raw, bytes)
                else str(version_raw)
            )
            payload = (
                payload_raw.decode("utf-8")
                if isinstance(payload_raw, bytes)
                else payload_raw
            )
            return CacheLookup(
                version=version, payload=payload, started_at=started_at
            )
        except (RedisError, OSError, TimeoutError, ValueError):
            return None

    async def publish(
        self, params_hash: str, lookup: CacheLookup | None, payload_json: str
    ) -> bool:
        if self._client is None or lookup is None or self._ttl_ms <= 0:
            return False
        elapsed_ms = max(0, int((self._clock() - lookup.started_at) * 1000))
        remaining_ms = min(self._ttl_ms, self._ttl_ms - elapsed_ms)
        if remaining_ms <= 0:
            return False
        cache_key = f"{KEY_PREFIX}:v{lookup.version}:{params_hash}"
        try:
            written = await self._client.eval(
                _PUBLISH_SCRIPT,
                2,
                VERSION_KEY,
                cache_key,
                lookup.version,
                str(remaining_ms),
                payload_json,
            )
            return bool(written)
        except (RedisError, OSError, TimeoutError):
            return False

    async def invalidate(self) -> bool:
        if self._client is None:
            return False
        try:
            await self._client.incr(VERSION_KEY)
            return True
        except (RedisError, OSError, TimeoutError):
            return False

    async def close(self) -> None:
        if self._client is not None and hasattr(self._client, "aclose"):
            await self._client.aclose()


_default_cache: CatalogoCache | None = None


def get_catalogo_cache() -> CatalogoCache:
    global _default_cache
    if _default_cache is None:
        client = None
        if settings.redis_url:
            try:
                client = redis_async.from_url(
                    settings.redis_url,
                    decode_responses=True,
                    socket_connect_timeout=settings.redis_socket_timeout_seconds,
                    socket_timeout=settings.redis_socket_timeout_seconds,
                )
            except (RedisError, ValueError, TypeError, OSError) as exc:
                logger.warning(
                    "Redis catalog cache disabled due to invalid REDIS_URL (%s)",
                    type(exc).__name__,
                )
        _default_cache = CatalogoCache(
            client=client, ttl_seconds=settings.catalogo_cache_ttl_seconds
        )
    return _default_cache


async def close_default_cache() -> None:
    global _default_cache
    if _default_cache is not None:
        await _default_cache.close()
        _default_cache = None
