import asyncio
import os
import uuid
from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
from redis.asyncio import Redis

from app.assistant_store import (
    AssistantQuotaExceeded,
    AssistantRateLimitExceeded,
    AssistantStore,
    AssistantStoreUnavailable,
)


class FakeRedis:
    def __init__(self, result=(1, 0)):
        self.result = result
        self.calls = []
        self.values = {}

    async def eval(self, script, numkeys, *args):
        self.calls.append((script, numkeys, args))
        return self.result

    async def set(self, key, value, ex=None, nx=False, xx=False, keepttl=False):
        previous = self.values.get(key)
        if nx and previous is not None:
            return None
        if xx and previous is None:
            return None
        ttl = previous[1] if keepttl else ex
        self.values[key] = (value, ttl, nx)
        return True

    async def get(self, key):
        return self.values.get(key, (None,))[0]

    async def delete(self, key):
        return self.values.pop(key, None) is not None


@pytest.mark.asyncio
async def test_guest_quota_is_reserved_for_ip_and_device_until_argentina_midnight():
    redis = FakeRedis()
    store = AssistantStore(redis)
    now = datetime(
        2026,
        12,
        10,
        23,
        30,
        tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"),
    )

    reservation = await store.reserve_daily_quota(
        account_id=None,
        ip_address="203.0.113.10",
        device_id="device-token",
        now=now,
    )

    assert len(reservation.keys) == 2
    assert all(
        "203.0.113.10" not in key and "device-token" not in key
        for key in reservation.keys
    )
    assert reservation.expires_at.isoformat() == "2026-12-11T00:00:00-03:00"
    script, numkeys, args = redis.calls[0]
    assert "INCR" in script
    assert numkeys == 2
    assert args[-1] == 1800
    assert args[2:4] == (3, 3)


@pytest.mark.asyncio
async def test_account_quota_uses_one_counter():
    redis = FakeRedis()
    store = AssistantStore(redis)

    reservation = await store.reserve_daily_quota(
        account_id="account-123",
        ip_address="203.0.113.10",
        device_id="device-token",
        now=datetime(
            2026,
            12,
            10,
            12,
            tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"),
        ),
    )

    assert len(reservation.keys) == 1
    assert redis.calls[0][1] == 1
    assert redis.calls[0][2][1] == 30


@pytest.mark.asyncio
async def test_global_model_preference_can_return_to_default():
    redis = FakeRedis()
    store = AssistantStore(redis)

    await store.set_model_preference("llama3.2:latest")
    assert await store.get_model_preference() == "llama3.2:latest"
    await store.set_model_preference(None)
    assert await store.get_model_preference() is None


@pytest.mark.asyncio
async def test_guest_quota_exceeded_raises_without_reservation():
    redis = FakeRedis(result=(0, 2))
    store = AssistantStore(redis)

    with pytest.raises(AssistantQuotaExceeded):
        await store.reserve_daily_quota(
            account_id=None,
            ip_address="203.0.113.10",
            device_id="device-token",
            now=datetime(
                2026,
                12,
                10,
                12,
                tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"),
            ),
        )


@pytest.mark.asyncio
async def test_burst_limit_checks_ip_and_device_in_one_atomic_script():
    redis = FakeRedis()
    store = AssistantStore(redis, burst_limit=10, burst_window_seconds=60)
    now = datetime(
        2026,
        12,
        10,
        12,
        tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"),
    )

    await store.check_burst_limit(
        ip_address="203.0.113.10",
        device_id="device-token",
        now=now,
    )

    script, numkeys, args = redis.calls[0]
    assert "ZADD" in script
    assert numkeys == 2
    assert args[3] == 60000
    assert args[4] == 10
    assert args[5]


@pytest.mark.asyncio
async def test_burst_limit_exhaustion_is_separate_from_daily_quota():
    redis = FakeRedis(result=(0, 1))
    store = AssistantStore(redis, burst_limit=10, burst_window_seconds=60)

    with pytest.raises(AssistantRateLimitExceeded):
        await store.check_burst_limit(
            ip_address="203.0.113.10",
            device_id="device-token",
            now=datetime(
                2026,
                12,
                10,
                12,
                tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"),
            ),
        )

    assert all(key.startswith("assistant:burst:") for key in redis.calls[0][2][:2])


@pytest.mark.asyncio
async def test_conversation_has_absolute_ttl_and_is_bound_to_owner():
    redis = FakeRedis()
    store = AssistantStore(redis, conversation_ttl_seconds=21600)

    await store.save_conversation(
        "conversation-id", "guest:device", {"step": "clarify"}
    )
    key = "assistant:conversation:conversation-id"
    assert redis.values[key][1:] == (21600, True)
    assert await store.get_conversation("conversation-id", "guest:device") == {
        "step": "clarify"
    }
    assert await store.get_conversation("conversation-id", "guest:other") is None


@pytest.mark.asyncio
async def test_update_conversation_keeps_absolute_ttl():
    redis = FakeRedis()
    store = AssistantStore(redis, conversation_ttl_seconds=21600)
    key = "assistant:conversation:conversation-id"
    await store.save_conversation(
        "conversation-id", "guest:device", {"pending": "option"}
    )

    assert await store.update_conversation(
        "conversation-id", "guest:device", {"pending": "location"}
    )

    assert redis.values[key][1] == 21600
    assert await store.get_conversation("conversation-id", "guest:device") == {
        "pending": "location"
    }
    assert not await store.update_conversation(
        "missing-conversation", "guest:device", {"pending": "location"}
    )


@pytest.mark.asyncio
async def test_redis_errors_fail_closed():
    class BrokenRedis(FakeRedis):
        async def eval(self, script, numkeys, *args):
            from redis.exceptions import ConnectionError

            raise ConnectionError("offline")

    store = AssistantStore(BrokenRedis())
    with pytest.raises(AssistantStoreUnavailable):
        await store.reserve_daily_quota(
            account_id="account-123",
            ip_address="203.0.113.10",
            device_id="device-token",
            now=datetime(
                2026,
                12,
                10,
                12,
                tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"),
            ),
        )
    with pytest.raises(AssistantStoreUnavailable):
        await store.check_burst_limit(
            ip_address="203.0.113.10",
            device_id="device-token",
            now=datetime(
                2026,
                12,
                10,
                12,
                tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"),
            ),
        )


@pytest.mark.asyncio
@pytest.mark.skipif(
    not os.getenv("ASSISTANT_REDIS_TEST_URL"),
    reason="requires ASSISTANT_REDIS_TEST_URL pointing at a disposable Redis",
)
async def test_real_redis_compare_and_delete_preserves_new_model():
    client = Redis.from_url(
        os.environ["ASSISTANT_REDIS_TEST_URL"], decode_responses=True
    )
    store = AssistantStore(client)
    try:
        await store.set_model_preference("new-model")
        assert not await store.clear_model_if_unchanged("old-model")
        assert await store.get_model_preference() == "new-model"
        assert await store.clear_model_if_unchanged("new-model")
        assert await store.get_model_preference() is None
    finally:
        await store.set_model_preference(None)
        await client.aclose()


@pytest.mark.asyncio
@pytest.mark.skipif(
    not os.getenv("ASSISTANT_REDIS_TEST_URL"),
    reason="requires ASSISTANT_REDIS_TEST_URL pointing at a disposable Redis",
)
async def test_real_redis_never_reserves_more_than_three_concurrent_guest_queries():
    client = Redis.from_url(
        os.environ["ASSISTANT_REDIS_TEST_URL"], decode_responses=True
    )
    store = AssistantStore(client, guest_daily_limit=3)
    unique = uuid.uuid4().hex

    async def reserve(index):
        try:
            return await store.reserve_daily_quota(
                account_id=None,
                ip_address=f"ip-{unique}",
                device_id=f"device-{unique}-{index}",
            )
        except AssistantQuotaExceeded:
            return None

    reservations = await asyncio.gather(*(reserve(index) for index in range(12)))
    accepted = [reservation for reservation in reservations if reservation is not None]
    assert len(accepted) == 3

    for reservation in accepted:
        await store.release_reservation(reservation)

    async def check_burst(index):
        try:
            await store.check_burst_limit(
                ip_address=f"burst-ip-{unique}",
                device_id=f"burst-device-{unique}-{index}",
            )
            return True
        except AssistantRateLimitExceeded:
            return False

    burst_results = await asyncio.gather(*(check_burst(index) for index in range(25)))
    assert sum(burst_results) == 10
    await client.aclose()


@pytest.mark.asyncio
@pytest.mark.skipif(
    not os.getenv("ASSISTANT_REDIS_TEST_URL"),
    reason="requires ASSISTANT_REDIS_TEST_URL pointing at a disposable Redis",
)
async def test_real_redis_conversation_update_keeps_remaining_ttl():
    client = Redis.from_url(
        os.environ["ASSISTANT_REDIS_TEST_URL"], decode_responses=True
    )
    store = AssistantStore(client, conversation_ttl_seconds=21600)
    conversation_id = uuid.uuid4().hex
    await store.save_conversation(
        conversation_id, "guest:device", {"pending": "option"}
    )
    key = store._conversation_key(conversation_id)
    original_ttl = await client.ttl(key)

    assert await store.update_conversation(
        conversation_id, "guest:device", {"pending": "location"}
    )

    updated_ttl = await client.ttl(key)
    assert 0 < updated_ttl <= original_ttl
    await client.delete(key)
    await client.aclose()
