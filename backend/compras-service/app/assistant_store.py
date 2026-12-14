"""Redis-backed state and atomic daily quota reservations for the assistant."""

import hashlib
import json
import uuid
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from redis.asyncio import Redis
from redis.exceptions import RedisError

ARGENTINA = ZoneInfo("America/Argentina/Buenos_Aires")

_RESERVE_SCRIPT = """
for i = 1, #KEYS do
  local current = tonumber(redis.call('GET', KEYS[i]) or '0')
  local limit = tonumber(ARGV[i])
  if current >= limit then
    return {0, i}
  end
end
for i = 1, #KEYS do
  local current = redis.call('INCR', KEYS[i])
  if current == 1 then
    redis.call('EXPIRE', KEYS[i], tonumber(ARGV[#KEYS + 1]))
  end
end
return {1, 0}
"""

_RELEASE_SCRIPT = """
for i = 1, #KEYS do
  local current = tonumber(redis.call('GET', KEYS[i]) or '0')
  if current > 0 then
    redis.call('DECR', KEYS[i])
  end
end
return 1
"""

_BURST_SCRIPT = """
for i = 1, #KEYS do
  redis.call('ZREMRANGEBYSCORE', KEYS[i], '-inf', tonumber(ARGV[1]) - tonumber(ARGV[2]))
  local current = redis.call('ZCARD', KEYS[i])
  if current >= tonumber(ARGV[3]) then
    return {0, i}
  end
end
for i = 1, #KEYS do
  redis.call('ZADD', KEYS[i], tonumber(ARGV[1]), ARGV[4] .. ':' .. i)
  redis.call('PEXPIRE', KEYS[i], tonumber(ARGV[2]))
end
return {1, 0}
"""


class AssistantStoreUnavailable(Exception):
    """Redis could not verify or store assistant state."""


class AssistantQuotaExceeded(Exception):
    """One or more daily quota counters reached their limit."""


class AssistantRateLimitExceeded(Exception):
    """An IP address or device exceeded the assistant burst limit."""


@dataclass(frozen=True)
class QuotaReservation:
    keys: tuple[str, ...]
    expires_at: datetime


class AssistantStore:
    def __init__(
        self,
        redis_client: Redis,
        conversation_ttl_seconds: int = 21600,
        guest_daily_limit: int = 3,
        account_daily_limit: int = 30,
        burst_limit: int = 10,
        burst_window_seconds: int = 60,
    ) -> None:
        self._redis = redis_client
        self._conversation_ttl_seconds = conversation_ttl_seconds
        self._guest_daily_limit = guest_daily_limit
        self._account_daily_limit = account_daily_limit
        self._burst_limit = burst_limit
        self._burst_window_seconds = burst_window_seconds

    async def check_burst_limit(
        self,
        *,
        ip_address: str,
        device_id: str,
        now: datetime | None = None,
    ) -> None:
        timestamp_ms = int((now or datetime.now(ARGENTINA)).timestamp() * 1000)
        keys = tuple(
            f"assistant:burst:{self._digest(identifier)}"
            for identifier in (f"ip:{ip_address}", f"device:{device_id}")
        )
        try:
            result = await self._redis.eval(
                _BURST_SCRIPT,
                len(keys),
                *keys,
                timestamp_ms,
                self._burst_window_seconds * 1000,
                self._burst_limit,
                uuid.uuid4().hex,
            )
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc

        if int(result[0]) == 0:
            raise AssistantRateLimitExceeded

    async def reserve_daily_quota(
        self,
        *,
        account_id: str | None,
        ip_address: str,
        device_id: str,
        now: datetime | None = None,
    ) -> QuotaReservation:
        local_now = (now or datetime.now(ARGENTINA)).astimezone(ARGENTINA)
        next_midnight = datetime.combine(
            local_now.date() + timedelta(days=1), time.min, tzinfo=ARGENTINA
        )
        ttl_seconds = max(1, int((next_midnight - local_now).total_seconds()))
        day = local_now.date().isoformat()

        if account_id is not None:
            identifiers = (f"account:{account_id}",)
            limit = self._account_daily_limit
        else:
            identifiers = (f"ip:{ip_address}", f"device:{device_id}")
            limit = self._guest_daily_limit

        keys = tuple(
            f"assistant:quota:{day}:{self._digest(identifier)}"
            for identifier in identifiers
        )
        try:
            result = await self._redis.eval(
                _RESERVE_SCRIPT,
                len(keys),
                *keys,
                *([limit] * len(keys)),
                ttl_seconds,
            )
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc

        if int(result[0]) == 0:
            raise AssistantQuotaExceeded
        return QuotaReservation(keys=keys, expires_at=next_midnight)

    async def release_reservation(self, reservation: QuotaReservation) -> None:
        try:
            await self._redis.eval(
                _RELEASE_SCRIPT, len(reservation.keys), *reservation.keys
            )
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc

    async def close(self) -> None:
        await self._redis.aclose()

    async def get_model_preference(self) -> str | None:
        try:
            model = await self._redis.get("assistant:model:global")
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc
        return model if isinstance(model, str) and model else None

    async def set_model_preference(self, model: str | None) -> None:
        key = "assistant:model:global"
        try:
            if model is None:
                await self._redis.delete(key)
            else:
                await self._redis.set(key, model)
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc

    async def clear_model_if_unchanged(self, model: str) -> bool:
        script = """
        if redis.call('GET', KEYS[1]) == ARGV[1] then
          return redis.call('DEL', KEYS[1])
        end
        return 0
        """
        try:
            return bool(
                await self._redis.eval(script, 1, "assistant:model:global", model)
            )
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc

    async def save_conversation(
        self, conversation_id: str, owner_id: str, state: dict[str, Any]
    ) -> None:
        value = json.dumps({"owner_id": owner_id, "state": state})
        try:
            await self._redis.set(
                self._conversation_key(conversation_id),
                value,
                ex=self._conversation_ttl_seconds,
                nx=True,
            )
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc

    async def update_conversation(
        self, conversation_id: str, owner_id: str, state: dict[str, Any]
    ) -> bool:
        value = json.dumps({"owner_id": owner_id, "state": state})
        try:
            updated = await self._redis.set(
                self._conversation_key(conversation_id),
                value,
                xx=True,
                keepttl=True,
            )
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc
        return bool(updated)

    async def get_conversation(
        self, conversation_id: str, owner_id: str
    ) -> dict[str, Any] | None:
        try:
            raw = await self._redis.get(self._conversation_key(conversation_id))
        except RedisError as exc:
            raise AssistantStoreUnavailable from exc
        if raw is None:
            return None
        try:
            conversation = json.loads(raw)
        except (TypeError, ValueError):
            return None
        if conversation.get("owner_id") != owner_id:
            return None
        state = conversation.get("state")
        return state if isinstance(state, dict) else None

    @staticmethod
    def _digest(value: str) -> str:
        return hashlib.sha256(value.encode("utf-8")).hexdigest()

    @staticmethod
    def _conversation_key(conversation_id: str) -> str:
        return f"assistant:conversation:{conversation_id}"
