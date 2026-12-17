import json
import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.database import get_session
from app.identity import current_organizer
from app.main import app
from tests.conftest import TEST_OWNER_ID, evento_payload


@pytest.fixture()
def reservations_auth_env(monkeypatch):
    monkeypatch.setenv(
        "RESERVATIONS_SERVICE_CREDENTIALS_JSON",
        json.dumps(
            {
                "purchases": {"token": "purchases-secret", "reservations_write": True},
                "readonly": {"token": "readonly-secret", "reservations_write": False},
            }
        ),
    )


async def _create_evento(session) -> tuple[str, str]:
    app.dependency_overrides[get_session] = lambda: session
    app.dependency_overrides[current_organizer] = lambda: TEST_OWNER_ID
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as c:
            res = await c.post("/eventos", json=evento_payload())
            assert res.status_code == 201
            data = res.json()
            return data["id"], data["modalidades"][0]["id"]
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_reservas_sin_credenciales_retorna_401(session, reservations_auth_env):
    evento_id, mod_id = await _create_evento(session)
    reserva_id = uuid.uuid4()
    app.dependency_overrides[get_session] = lambda: session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as c:
            r_post = await c.post(f"/eventos/{evento_id}/modalidades/{mod_id}/reservas")
            r_del = await c.delete(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas/{reserva_id}"
            )
            r_conf = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas/{reserva_id}/confirmar"
            )
            assert r_post.status_code == 401
            assert r_del.status_code == 401
            assert r_conf.status_code == 401
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_reservas_token_invalido_retorna_401(session, reservations_auth_env):
    evento_id, mod_id = await _create_evento(session)
    app.dependency_overrides[get_session] = lambda: session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as c:
            res = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers={"X-Service-Id": "purchases", "X-Service-Token": "wrong"},
            )
            assert res.status_code == 401
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_reservas_servicio_sin_permiso_retorna_403(
    session, reservations_auth_env
):
    evento_id, mod_id = await _create_evento(session)
    app.dependency_overrides[get_session] = lambda: session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as c:
            res = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers={
                    "X-Service-Id": "readonly",
                    "X-Service-Token": "readonly-secret",
                },
            )
            assert res.status_code == 403
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_reservas_sin_configuracion_retorna_503(session, monkeypatch):
    monkeypatch.delenv("RESERVATIONS_SERVICE_CREDENTIALS_JSON", raising=False)
    monkeypatch.delenv("EVENTS_RESERVATIONS_SERVICE_TOKEN", raising=False)
    evento_id, mod_id = await _create_evento(session)
    app.dependency_overrides[get_session] = lambda: session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as c:
            res = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers={
                    "X-Service-Id": "purchases",
                    "X-Service-Token": "purchases-secret",
                },
            )
            assert res.status_code == 503
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_reservas_con_json_vacio_usa_fallback_de_token(session, monkeypatch):
    monkeypatch.setenv("RESERVATIONS_SERVICE_CREDENTIALS_JSON", "")
    monkeypatch.setenv("EVENTS_RESERVATIONS_SERVICE_TOKEN", "fallback-secret")
    evento_id, mod_id = await _create_evento(session)
    app.dependency_overrides[get_session] = lambda: session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as c:
            ok_res = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers={
                    "X-Service-Id": "purchases",
                    "X-Service-Token": "fallback-secret",
                },
            )
            wrong_token = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers={"X-Service-Id": "purchases", "X-Service-Token": "wrong"},
            )
            wrong_id = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers={
                    "X-Service-Id": "other",
                    "X-Service-Token": "fallback-secret",
                },
            )
            assert ok_res.status_code == 201
            assert wrong_token.status_code == 401
            assert wrong_id.status_code == 401
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_reservas_json_invalido_retorna_503_con_fallback(session, monkeypatch):
    monkeypatch.setenv("RESERVATIONS_SERVICE_CREDENTIALS_JSON", "{invalid")
    monkeypatch.setenv("EVENTS_RESERVATIONS_SERVICE_TOKEN", "fallback-secret")
    evento_id, mod_id = await _create_evento(session)
    app.dependency_overrides[get_session] = lambda: session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as c:
            res = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers={
                    "X-Service-Id": "purchases",
                    "X-Service-Token": "fallback-secret",
                },
            )
            assert res.status_code == 503
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_reservas_con_credenciales_validas_flujo_completo(
    session, reservations_auth_env
):
    evento_id, mod_id = await _create_evento(session)
    headers = {
        "X-Service-Id": "purchases",
        "X-Service-Token": "purchases-secret",
    }
    app.dependency_overrides[get_session] = lambda: session
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as c:
            r1 = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers=headers,
            )
            assert r1.status_code == 201
            reserva_id = r1.json()["reserva_id"]

            r_conf = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas/{reserva_id}/confirmar",
                headers=headers,
            )
            assert r_conf.status_code == 200

            r2 = await c.post(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas",
                headers=headers,
            )
            assert r2.status_code == 201
            reserva2_id = r2.json()["reserva_id"]

            r_del = await c.delete(
                f"/eventos/{evento_id}/modalidades/{mod_id}/reservas/{reserva2_id}",
                headers=headers,
            )
            assert r_del.status_code == 200
    finally:
        app.dependency_overrides.clear()
