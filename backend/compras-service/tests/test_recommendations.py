import uuid
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from httpx import ASGITransport, AsyncClient

from app.events_client import EventsClient, get_events_client
from app.identity import current_customer
from app.main import app
from app.models import Compra

OTHER_CUSTOMER_ID = uuid.UUID("00000000-0000-4000-8000-000000000099")


def _future_iso(days: int, hour: int = 20) -> str:
    dt = (datetime.now(timezone.utc) + timedelta(days=days)).replace(
        hour=hour, minute=0, second=0, microsecond=0
    )
    return dt.isoformat()


def _make_catalog_event(
    *,
    event_id: str | None = None,
    nombre: str = "Evento Demo",
    descripcion: str | None = None,
    ciudad: str | None = "Córdoba",
    provincia: str | None = "Córdoba",
    venue: str = "Teatro",
    fecha: str | None = None,
    modalidades: list[dict] | None = None,
) -> dict:
    return {
        "id": event_id or str(uuid.uuid4()),
        "nombre": nombre,
        "descripcion": descripcion,
        "fecha": fecha or _future_iso(5),
        "ciudad": ciudad,
        "provincia": provincia,
        "venue": venue,
        "imagen_url": None,
        "modalidades": modalidades
        or [{"id": str(uuid.uuid4()), "nombre": "General", "tipo": "general"}],
    }


def _install_fake_events(
    *,
    catalog_events: list[dict],
    availability: dict[tuple[str, str], int] | None = None,
    detailed_events: dict[str, dict] | None = None,
    fail_catalog: bool = False,
    fail_availability: bool = False,
):
    avail = availability or {}
    details = detailed_events or {}

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/eventos/catalogo":
            if fail_catalog:
                return httpx.Response(503)
            return httpx.Response(
                200,
                json={"eventos": catalog_events, "pagina": 1, "total_paginas": 1},
            )
        if path.endswith("/disponibilidad"):
            if fail_availability:
                return httpx.Response(500)
            parts = path.split("/")
            eid, mid = parts[2], parts[4]
            disponibles = avail.get((eid, mid), 10)
            return httpx.Response(200, json={"disponibles": disponibles})
        if path.startswith("/eventos/"):
            eid = path.rsplit("/", 1)[-1]
            ev = details.get(eid)
            if ev is None:
                return httpx.Response(404, json={"detail": "not found"})
            return httpx.Response(200, json=ev)
        return httpx.Response(404)

    transport = httpx.MockTransport(handler)
    app.dependency_overrides[get_events_client] = lambda: EventsClient(
        "http://events", timeout=1.0, transport=transport
    )


@pytest.mark.asyncio
async def test_preferencias_crud_y_aislamiento(client: AsyncClient):
    # Estado inicial vacío
    resp = await client.get("/compras/preferencias")
    assert resp.status_code == 200
    assert resp.json()["texto"] is None

    # Rango invertido rechazado
    bad = await client.put(
        "/compras/preferencias",
        json={"fecha_desde": "2027-05-10", "fecha_hasta": "2027-05-01"},
    )
    assert bad.status_code == 400

    # Guardar preferencias válidas (incluyendo un solo día con extremos iguales)
    put_resp = await client.put(
        "/compras/preferencias",
        json={
            "texto": "  Jazz  ",
            "lugar": "Córdoba",
            "fecha_desde": "2027-05-10",
            "fecha_hasta": "2027-05-10",
            "tipo_modalidad": "numerado",
        },
    )
    assert put_resp.status_code == 200
    data = put_resp.json()
    assert data["texto"] == "Jazz"
    assert data["lugar"] == "Córdoba"
    assert data["fecha_desde"] == "2027-05-10"
    assert data["fecha_hasta"] == "2027-05-10"
    assert data["tipo_modalidad"] == "numerado"

    # Otra cuenta no ve ni modifica las preferencias del primer cliente
    app.dependency_overrides[current_customer] = lambda: OTHER_CUSTOMER_ID
    other_get = await client.get("/compras/preferencias")
    assert other_get.status_code == 200
    assert other_get.json()["texto"] is None

    other_del = await client.delete("/compras/preferencias")
    assert other_del.status_code == 204

    # El primer cliente conserva sus preferencias intactas
    app.dependency_overrides[current_customer] = (
        lambda: uuid.UUID("00000000-0000-4000-8000-000000000002")
    )
    still_there = await client.get("/compras/preferencias")
    assert still_there.json()["texto"] == "Jazz"

    # Eliminar preferencias propias
    del_resp = await client.delete("/compras/preferencias")
    assert del_resp.status_code == 204
    after_del = await client.get("/compras/preferencias")
    assert after_del.json()["texto"] is None


@pytest.mark.asyncio
async def test_preferencias_requieren_autenticacion():
    app.dependency_overrides.clear()
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as anon:
        assert (await anon.get("/compras/preferencias")).status_code == 401
        assert (await anon.put("/compras/preferencias", json={})).status_code == 401
        assert (await anon.delete("/compras/preferencias")).status_code == 401
        assert (await anon.get("/compras/recomendaciones")).status_code == 401


@pytest.mark.asyncio
async def test_recomendaciones_por_preferencias_coincidencia_parcial_y_empates(
    client: AsyncClient,
):
    ev_best_fecha = _future_iso(4, 21)
    target_date = (
        datetime.fromisoformat(ev_best_fecha)
        .astimezone(timezone(timedelta(hours=-3)))
        .date()
    )

    ev_best = _make_catalog_event(
        event_id="00000000-0000-4000-8000-000000000010",
        nombre="Noche de Música Indie",
        ciudad="Córdoba",
        fecha=ev_best_fecha,
        modalidades=[{"id": str(uuid.uuid4()), "nombre": "Platea", "tipo": "numerado"}],
    )
    ev_partial = _make_catalog_event(
        event_id="00000000-0000-4000-8000-000000000020",
        nombre="Feria de Diseño",
        ciudad="Cordoba",  # sin tilde, debe normalizar igual
        fecha=_future_iso(2, 18),
        modalidades=[{"id": str(uuid.uuid4()), "nombre": "General", "tipo": "general"}],
    )
    ev_zero_match = _make_catalog_event(
        event_id="00000000-0000-4000-8000-000000000030",
        nombre="Teatro Clásico",
        ciudad="Salta",
        provincia="Salta",
        fecha=_future_iso(3, 19),
        modalidades=[{"id": str(uuid.uuid4()), "nombre": "General", "tipo": "general"}],
    )
    _install_fake_events(catalog_events=[ev_zero_match, ev_partial, ev_best])

    await client.put(
        "/compras/preferencias",
        json={
            "texto": "musica",  # sin tilde
            "lugar": "Córdoba",
            "fecha_desde": target_date.isoformat(),
            "fecha_hasta": target_date.isoformat(),
            "tipo_modalidad": "numerado",
        },
    )

    resp = await client.get("/compras/recomendaciones")
    assert resp.status_code == 200
    body = resp.json()
    assert body["criterio"] == "preferencias"
    # ev_best (4 pts), ev_partial (1 pt por lugar), ev_zero_match (0 pts, NO excluido)
    assert [e["id"] for e in body["eventos"]] == [
        ev_best["id"],
        ev_partial["id"],
        ev_zero_match["id"],
    ]
    assert [e["score"] for e in body["eventos"]] == [4, 1, 0]


@pytest.mark.asyncio
async def test_recomendaciones_por_historial_y_restablecimiento(
    client: AsyncClient, session_factory
):
    ev_hist_id = uuid.uuid4()
    mod_hist_id = uuid.uuid4()

    async with session_factory() as s:
        s.add(
            Compra(
                cliente_id=uuid.UUID("00000000-0000-4000-8000-000000000002"),
                evento_id=ev_hist_id,
                modalidad_id=mod_hist_id,
                reserva_id=uuid.uuid4(),
                idempotency_key="hist-1",
            )
        )
        # Compra de otro cliente que NO debe influir
        s.add(
            Compra(
                cliente_id=OTHER_CUSTOMER_ID,
                evento_id=uuid.uuid4(),
                modalidad_id=uuid.uuid4(),
                reserva_id=uuid.uuid4(),
                idempotency_key="other-1",
            )
        )
        await s.commit()

    ev_match_both = _make_catalog_event(
        nombre="Show Rosario Numerado",
        ciudad="Rosario",
        fecha=_future_iso(10),
        modalidades=[{"id": str(uuid.uuid4()), "nombre": "Platea", "tipo": "numerado"}],
    )
    ev_match_city = _make_catalog_event(
        nombre="Show Rosario General",
        ciudad="Rosario",
        fecha=_future_iso(3),
        modalidades=[{"id": str(uuid.uuid4()), "nombre": "General", "tipo": "general"}],
    )
    ev_other = _make_catalog_event(
        nombre="Show Mendoza",
        ciudad="Mendoza",
        fecha=_future_iso(2),
        modalidades=[{"id": str(uuid.uuid4()), "nombre": "General", "tipo": "general"}],
    )

    _install_fake_events(
        catalog_events=[ev_other, ev_match_city, ev_match_both],
        detailed_events={
            str(ev_hist_id): {
                "id": str(ev_hist_id),
                "ciudad": "Rosario",
                "modalidades": [{"id": str(mod_hist_id), "tipo": "numerado"}],
            }
        },
    )

    # Primero con preferencias explícitas -> usa preferencias
    await client.put("/compras/preferencias", json={"lugar": "Mendoza"})
    pref_res = await client.get("/compras/recomendaciones")
    assert pref_res.json()["criterio"] == "preferencias"
    assert pref_res.json()["eventos"][0]["id"] == ev_other["id"]

    # Al eliminar preferencias -> vuelve a historial
    await client.delete("/compras/preferencias")
    hist_res = await client.get("/compras/recomendaciones")
    assert hist_res.status_code == 200
    body = hist_res.json()
    assert body["criterio"] == "historial"
    assert [e["id"] for e in body["eventos"]] == [
        ev_match_both["id"],
        ev_match_city["id"],
        ev_other["id"],
    ]
    assert [e["score"] for e in body["eventos"]] == [2, 1, 0]


@pytest.mark.asyncio
async def test_recomendaciones_cliente_nuevo_filtra_pasados_y_agotados(
    client: AsyncClient,
):
    mod_agotada = str(uuid.uuid4())
    mod_ok = str(uuid.uuid4())
    ev_pasado = _make_catalog_event(nombre="Pasado", fecha=_future_iso(-2))
    ev_agotado = _make_catalog_event(
        nombre="Agotado",
        fecha=_future_iso(2),
        modalidades=[{"id": mod_agotada, "nombre": "General", "tipo": "general"}],
    )
    ev_proximo_2 = _make_catalog_event(
        nombre="Segundo",
        fecha=_future_iso(6),
        modalidades=[{"id": mod_ok, "nombre": "General", "tipo": "general"}],
    )
    ev_proximo_1 = _make_catalog_event(
        nombre="Primero",
        fecha=_future_iso(3),
    )

    _install_fake_events(
        catalog_events=[ev_pasado, ev_agotado, ev_proximo_2, ev_proximo_1],
        availability={(ev_agotado["id"], mod_agotada): 0},
    )

    resp = await client.get("/compras/recomendaciones")
    assert resp.status_code == 200
    body = resp.json()
    assert body["criterio"] == "proximos"
    assert [e["id"] for e in body["eventos"]] == [
        ev_proximo_1["id"],
        ev_proximo_2["id"],
    ]


@pytest.mark.asyncio
async def test_recomendaciones_historial_sin_senales_y_503_eventos(
    client: AsyncClient, session_factory
):
    ev_hist_id = uuid.uuid4()
    async with session_factory() as s:
        s.add(
            Compra(
                cliente_id=uuid.UUID("00000000-0000-4000-8000-000000000002"),
                evento_id=ev_hist_id,
                modalidad_id=uuid.uuid4(),
                reserva_id=uuid.uuid4(),
                idempotency_key="hist-empty-signals",
            )
        )
        await s.commit()

    ev_1 = _make_catalog_event(nombre="A", fecha=_future_iso(2))
    _install_fake_events(
        catalog_events=[ev_1],
        detailed_events={
            str(ev_hist_id): {"id": str(ev_hist_id), "ciudad": None, "modalidades": []}
        },
    )
    res = await client.get("/compras/recomendaciones")
    assert res.status_code == 200
    assert res.json()["criterio"] == "proximos"

    # Eventos caído -> 503
    _install_fake_events(catalog_events=[], fail_catalog=True)
    res_503 = await client.get("/compras/recomendaciones")
    assert res_503.status_code == 503


@pytest.mark.asyncio
async def test_recomendaciones_disponibilidad_4xx_inesperado_retorna_503(
    client: AsyncClient,
):
    ev = _make_catalog_event(nombre="Evento", fecha=_future_iso(2))

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/eventos/catalogo":
            return httpx.Response(
                200,
                json={"eventos": [ev], "pagina": 1, "total_paginas": 1},
            )
        if request.url.path.endswith("/disponibilidad"):
            return httpx.Response(400, json={"detail": "bad request"})
        return httpx.Response(404)

    transport = httpx.MockTransport(handler)
    app.dependency_overrides[get_events_client] = lambda: EventsClient(
        "http://events", timeout=1.0, transport=transport
    )

    resp = await client.get("/compras/recomendaciones")
    assert resp.status_code == 503
