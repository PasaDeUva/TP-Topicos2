import asyncio
import json
import logging
from collections.abc import Callable
from unittest.mock import AsyncMock

import pytest
from httpx import AsyncClient
from redis.exceptions import ConnectionError as RedisConnectionError

import app.routers as routers_module
from app.cache import (
    VERSION_KEY,
    CatalogoCache,
    close_default_cache,
    get_catalogo_cache,
)
from app.config import settings
from app.main import app
from tests.conftest import evento_payload


class _FakeAsyncRedis:
    """Doble en memoria para probar atomicidad Lua, TTL y fallos de Redis."""

    def __init__(self, clock: Callable[[], float]):
        self._clock = clock
        self._data: dict[str, tuple[str, float | None]] = {}
        self.fail_read = False
        self.fail_publish = False
        self.fail_incr = False
        self.eval_calls = 0

    def _get_raw(self, key: str) -> str | None:
        entry = self._data.get(key)
        if entry is None:
            return None
        value, expires_at = entry
        if expires_at is not None and self._clock() >= expires_at:
            del self._data[key]
            return None
        return value

    async def incr(self, key: str) -> int:
        if self.fail_incr:
            raise RedisConnectionError("redis incr down")
        current = int(self._get_raw(key) or "0") + 1
        self._data[key] = (str(current), None)
        return current

    async def eval(self, script: str, numkeys: int, *args):
        self.eval_calls += 1
        if numkeys == 1:
            if self.fail_read:
                raise RedisConnectionError("redis read down")
            version_key = args[0]
            prefix, params_hash = args[1], args[2]
            version = self._get_raw(version_key) or "0"
            cache_key = f"{prefix}:v{version}:{params_hash}"
            return [version, self._get_raw(cache_key)]

        if self.fail_publish:
            raise RedisConnectionError("redis publish down")
        version_key, cache_key = args[0], args[1]
        expected_version, ttl_ms_str, payload_json = args[2], args[3], args[4]
        current = self._get_raw(version_key) or "0"
        if current != expected_version:
            return 0
        expires_at = self._clock() + (int(ttl_ms_str) / 1000.0)
        self._data[cache_key] = (payload_json, expires_at)
        return 1

    def keys(self) -> list[str]:
        return [k for k in list(self._data) if self._get_raw(k) is not None]

    def ttl_remaining(self, key: str) -> float | None:
        if self._get_raw(key) is None:
            return None
        _, expires_at = self._data[key]
        return None if expires_at is None else expires_at - self._clock()


@pytest.fixture
def fake_cache_setup():
    now = [100.0]
    redis_fake = _FakeAsyncRedis(clock=lambda: now[0])
    cache = CatalogoCache(client=redis_fake, ttl_seconds=60, clock=lambda: now[0])
    app.dependency_overrides[get_catalogo_cache] = lambda: cache
    yield redis_fake, cache, now
    app.dependency_overrides.pop(get_catalogo_cache, None)


def test_config_redis_defaults():
    from app.config import Settings

    cfg = Settings()
    assert cfg.redis_url is None
    assert cfg.catalogo_cache_ttl_seconds == 60
    assert cfg.redis_socket_timeout_seconds == 0.3


async def test_cache_hit_y_clavesNormalizadas_success(
    client: AsyncClient, fake_cache_setup, monkeypatch
):
    redis_fake, _cache, _now = fake_cache_setup
    await client.post(
        "/eventos",
        json=evento_payload(
            nombre="Show Cacheable",
            ciudad="Córdoba",
            provincia="Córdoba",
            imagen_url="https://example.com/portada.jpg",
        ),
    )

    real_fetch = routers_module._fetch_catalogo_pagina
    calls = 0

    async def tracked_fetch(*args, **kwargs):
        nonlocal calls
        calls += 1
        return await real_fetch(*args, **kwargs)

    monkeypatch.setattr(routers_module, "_fetch_catalogo_pagina", tracked_fetch)

    r1 = await client.get("/eventos/catalogo?ciudad=%20c%C3%B3rdoba%20&tamano=250")
    assert r1.status_code == 200
    assert calls == 1

    r2 = await client.get("/eventos/catalogo?ciudad=Córdoba&tamano=100")
    assert r2.status_code == 200
    assert r2.json() == r1.json()
    assert calls == 1

    cache_keys = [k for k in redis_fake.keys() if k != VERSION_KEY]
    assert len(cache_keys) == 1
    ttl_left = redis_fake.ttl_remaining(cache_keys[0])
    assert ttl_left is not None and 0 < ttl_left <= 60
    cached_raw = redis_fake._get_raw(cache_keys[0])
    assert cached_raw is not None
    cached_json = json.loads(cached_raw)
    assert "cupo" not in cached_raw
    assert "precio" not in cached_raw
    assert "asientos" not in cached_raw
    assert "owner_id" not in cached_raw
    assert cached_json["eventos"][0]["ciudad"] == "Córdoba"
    assert cached_json["eventos"][0]["imagen_url"] == "https://example.com/portada.jpg"


async def test_cache_ttlExpiracion_refrescaDesdeDB(
    client: AsyncClient, fake_cache_setup, monkeypatch
):
    _redis_fake, _cache, now = fake_cache_setup
    await client.post(
        "/eventos",
        json=evento_payload(nombre="Show TTL", ciudad="Mendoza", provincia="Mendoza"),
    )

    real_fetch = routers_module._fetch_catalogo_pagina
    calls = 0

    async def tracked_fetch(*args, **kwargs):
        nonlocal calls
        calls += 1
        return await real_fetch(*args, **kwargs)

    monkeypatch.setattr(routers_module, "_fetch_catalogo_pagina", tracked_fetch)

    assert (await client.get("/eventos/catalogo?ciudad=Mendoza")).status_code == 200
    assert calls == 1

    now[0] += 59.0
    assert (await client.get("/eventos/catalogo?ciudad=Mendoza")).status_code == 200
    assert calls == 1

    now[0] += 2.0
    assert (await client.get("/eventos/catalogo?ciudad=Mendoza")).status_code == 200
    assert calls == 2


async def test_cache_invalidacionEnAltasEdicionesYBajas_success(
    client: AsyncClient, fake_cache_setup
):
    redis_fake, _cache, _now = fake_cache_setup
    r_inicial = await client.get("/eventos/catalogo?ciudad=Salta")
    assert r_inicial.status_code == 200
    assert r_inicial.json()["eventos"] == []

    creado = await client.post(
        "/eventos",
        json=evento_payload(nombre="Salta 1", ciudad="Salta", provincia="Salta"),
    )
    assert creado.status_code == 201
    assert redis_fake._get_raw(VERSION_KEY) == "1"

    r_alta = await client.get("/eventos/catalogo?ciudad=Salta")
    assert [e["nombre"] for e in r_alta.json()["eventos"]] == ["Salta 1"]

    evento_id = creado.json()["id"]
    mod_id = creado.json()["modalidades"][0]["id"]
    await client.post(f"/eventos/{evento_id}/modalidades/{mod_id}/reservas")
    assert redis_fake._get_raw(VERSION_KEY) == "1"

    put_resp = await client.put(
        f"/eventos/{evento_id}",
        json=evento_payload(
            nombre="Salta 2",
            ciudad="Salta",
            provincia="Salta",
            modalidades=[
                {
                    "id": mod_id,
                    "nombre": "Campo General",
                    "tipo": "general",
                    "precio": "5000.00",
                    "cupo": 100,
                }
            ],
        ),
    )
    assert put_resp.status_code == 200
    assert redis_fake._get_raw(VERSION_KEY) == "2"
    r_edit = await client.get("/eventos/catalogo?ciudad=Salta")
    assert [e["nombre"] for e in r_edit.json()["eventos"]] == ["Salta 2"]

    await client.delete(f"/eventos/{evento_id}")
    assert redis_fake._get_raw(VERSION_KEY) == "3"
    r_baja = await client.get("/eventos/catalogo?ciudad=Salta")
    assert r_baja.json()["eventos"] == []


async def test_cache_concurrenciaLecturaAntesDeEscrituraNoRepueblaObsoletos(
    client: AsyncClient, fake_cache_setup, monkeypatch
):
    redis_fake, _cache, _now = fake_cache_setup
    creado = await client.post(
        "/eventos",
        json=evento_payload(nombre="Nombre Viejo", ciudad="Jujuy", provincia="Jujuy"),
    )
    evento_id = creado.json()["id"]

    real_fetch = routers_module._fetch_catalogo_pagina
    db_read_done = asyncio.Event()
    allow_publish = asyncio.Event()
    slow_once = [True]

    async def slow_first_fetch(*args, **kwargs):
        data = await real_fetch(*args, **kwargs)
        if slow_once[0]:
            slow_once[0] = False
            db_read_done.set()
            await allow_publish.wait()
        return data

    monkeypatch.setattr(routers_module, "_fetch_catalogo_pagina", slow_first_fetch)

    async def slow_reader():
        return await client.get("/eventos/catalogo?ciudad=Jujuy")

    reader_task = asyncio.create_task(slow_reader())
    await db_read_done.wait()

    put_resp = await client.put(
        f"/eventos/{evento_id}",
        json=evento_payload(nombre="Nombre Nuevo", ciudad="Jujuy", provincia="Jujuy"),
    )
    assert put_resp.status_code == 200
    allow_publish.set()

    stale_resp = await reader_task
    assert stale_resp.status_code == 200
    assert [e["nombre"] for e in stale_resp.json()["eventos"]] == ["Nombre Viejo"]

    # La versión cambió en Redis, por lo que la lectura vieja no pudo cachearse
    version = redis_fake._get_raw(VERSION_KEY)
    stale_keys = [k for k in redis_fake.keys() if k != VERSION_KEY]
    assert stale_keys == []

    fresh_resp = await client.get("/eventos/catalogo?ciudad=Jujuy")
    assert fresh_resp.status_code == 200
    assert [e["nombre"] for e in fresh_resp.json()["eventos"]] == ["Nombre Nuevo"]
    fresh_keys = [k for k in redis_fake.keys() if f":v{version}:" in k]
    assert len(fresh_keys) == 1


async def test_cache_falloRedis_fallbackDBYSinRepoblarObsoletos(
    client: AsyncClient, fake_cache_setup, monkeypatch
):
    redis_fake, cache, now = fake_cache_setup
    creado = await client.post(
        "/eventos",
        json=evento_payload(nombre="Resiliente", ciudad="Neuquén", provincia="Neuquén"),
    )
    evento_id = creado.json()["id"]

    # Fallo al leer Redis: consulta DB sin escribir en cache aunque recupere
    redis_fake.fail_read = True
    real_fetch = routers_module._fetch_catalogo_pagina

    async def recover_after_db(*args, **kwargs):
        data = await real_fetch(*args, **kwargs)
        redis_fake.fail_read = False
        return data

    monkeypatch.setattr(routers_module, "_fetch_catalogo_pagina", recover_after_db)
    r_fallback = await client.get("/eventos/catalogo?ciudad=Neuquén")
    assert r_fallback.status_code == 200
    assert [e["nombre"] for e in r_fallback.json()["eventos"]] == ["Resiliente"]
    assert [k for k in redis_fake.keys() if k != VERSION_KEY] == []

    # Falla invalidación en PUT: no rompe escritura y la entrada vence <= 60s
    monkeypatch.setattr(routers_module, "_fetch_catalogo_pagina", real_fetch)
    await client.get("/eventos/catalogo?ciudad=Neuquén")
    cache_keys = [k for k in redis_fake.keys() if k != VERSION_KEY]
    assert len(cache_keys) == 1

    redis_fake.fail_incr = True
    put_resp = await client.put(
        f"/eventos/{evento_id}",
        json=evento_payload(
            nombre="Actualizado", ciudad="Neuquén", provincia="Neuquén"
        ),
    )
    assert put_resp.status_code == 200
    redis_fake.fail_incr = False

    # Aún con invalidación fallida, a los 60s desde la lectura original vence
    now[0] += 60.1
    r_after_ttl = await client.get("/eventos/catalogo?ciudad=Neuquén")
    assert r_after_ttl.status_code == 200
    assert [e["nombre"] for e in r_after_ttl.json()["eventos"]] == ["Actualizado"]

    # JSON corrupto en Redis cae limpio a PostgreSQL
    key_actual = [k for k in redis_fake.keys() if k != VERSION_KEY][0]
    redis_fake._data[key_actual] = ("{corrupto", now[0] + 30.0)
    r_corrupt = await client.get("/eventos/catalogo?ciudad=Neuquén")
    assert r_corrupt.status_code == 200
    assert [e["nombre"] for e in r_corrupt.json()["eventos"]] == ["Actualizado"]

    # Presupuesto TTL agotado (>60s durante consulta DB): no publica entrada vencida
    redis_fake._data.clear()

    async def slow_65s(*args, **kwargs):
        data = await real_fetch(*args, **kwargs)
        now[0] += 65.0
        return data

    monkeypatch.setattr(routers_module, "_fetch_catalogo_pagina", slow_65s)
    r_slow = await client.get("/eventos/catalogo?ciudad=Neuquén")
    assert r_slow.status_code == 200
    assert [k for k in redis_fake.keys() if k != VERSION_KEY] == []

    # Fallo al publicar en Redis no falla el GET
    cache_spy = AsyncMock(wraps=cache.publish)
    monkeypatch.setattr(cache, "publish", cache_spy)
    redis_fake.fail_publish = True
    monkeypatch.setattr(routers_module, "_fetch_catalogo_pagina", real_fetch)
    r_pub_fail = await client.get("/eventos/catalogo?ciudad=Neuquén")
    assert r_pub_fail.status_code == 200
    assert cache_spy.await_count == 1


async def test_cache_redisUrlInvalida_desactivaCacheYSigueOperando(
    client: AsyncClient, monkeypatch, caplog
):
    await close_default_cache()
    monkeypatch.setattr(settings, "redis_url", "not-a-redis-url")
    caplog.set_level(logging.WARNING, logger="app.cache")

    try:
        creado = await client.post(
            "/eventos",
            json=evento_payload(
                nombre="Sin Redis Valido", ciudad="Rosario", provincia="Santa Fe"
            ),
        )
        assert creado.status_code == 201
        evento_id = creado.json()["id"]

        catalogo = await client.get("/eventos/catalogo?ciudad=Rosario")
        assert catalogo.status_code == 200
        assert [e["nombre"] for e in catalogo.json()["eventos"]] == [
            "Sin Redis Valido"
        ]

        editado = await client.put(
            f"/eventos/{evento_id}",
            json=evento_payload(
                nombre="Sin Redis Editado", ciudad="Rosario", provincia="Santa Fe"
            ),
        )
        assert editado.status_code == 200

        eliminado = await client.delete(f"/eventos/{evento_id}")
        assert eliminado.status_code == 200

        catalogo_vacio = await client.get("/eventos/catalogo?ciudad=Rosario")
        assert catalogo_vacio.status_code == 200
        assert catalogo_vacio.json()["eventos"] == []

        assert any(
            "Redis catalog cache disabled" in rec.message for rec in caplog.records
        )
    finally:
        await close_default_cache()
