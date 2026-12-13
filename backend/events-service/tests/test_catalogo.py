from datetime import datetime, timezone

import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Asiento, Evento, Modalidad, Reserva, Sector
from tests.conftest import TEST_OWNER_ID, evento_payload


@pytest_asyncio.fixture(autouse=True)
async def clean_events_tables(session: AsyncSession):
    for model in (Reserva, Asiento, Sector, Modalidad, Evento):
        await session.execute(delete(model))
    await session.commit()


async def test_catalogo_vacio_success(client: AsyncClient):
    response = await client.get("/eventos/catalogo")

    assert response.status_code == 200
    assert response.json() == {"eventos": [], "pagina": 1, "total_paginas": 0}


async def test_catalogo_representacionDescriptivaSinStockNiInactivos(
    client: AsyncClient,
):
    activo = await client.post(
        "/eventos",
        json=evento_payload(
            nombre="Festival Activo",
            descripcion="Música en vivo",
            ciudad="Córdoba",
            provincia="Córdoba",
            venue="Quality Espacio",
            fecha="2027-06-12T20:00:00-03:00",
            modalidades=[
                {
                    "nombre": "General",
                    "tipo": "general",
                    "precio": "12000.00",
                    "cupo": 80,
                },
                {
                    "nombre": "Platea",
                    "tipo": "numerado",
                    "sectores": [
                        {
                            "nombre": "Sector A",
                            "precio": "18000.00",
                            "asientos": [{"fila": "A", "numero": 1}],
                        }
                    ],
                },
            ],
        ),
    )
    inactivo = await client.post(
        "/eventos",
        json=evento_payload(
            nombre="Festival Inactivo",
            ciudad="Córdoba",
            provincia="Córdoba",
        ),
    )
    await client.delete(f"/eventos/{inactivo.json()['id']}")

    response = await client.get("/eventos/catalogo")

    assert response.status_code == 200
    body = response.json()
    assert body["pagina"] == 1
    assert body["total_paginas"] == 1
    assert len(body["eventos"]) == 1
    item = body["eventos"][0]
    assert item["id"] == activo.json()["id"]
    assert item["venue"] == "Quality Espacio"
    assert item["ciudad"] == "Córdoba"
    assert item["provincia"] == "Córdoba"
    assert item["imagen_url"] is None
    mod_gen_id = activo.json()["modalidades"][0]["id"]
    mod_num_id = activo.json()["modalidades"][1]["id"]
    assert item["modalidades"] == [
        {"id": mod_gen_id, "nombre": "General", "tipo": "general"},
        {"id": mod_num_id, "nombre": "Platea", "tipo": "numerado"},
    ]
    for mod in item["modalidades"]:
        assert set(mod.keys()) == {"id", "nombre", "tipo"}


async def test_catalogo_filtrosParcialesZonasArgentinaYLegacy(
    client: AsyncClient, session: AsyncSession
):
    # 2026-06-15 01:00 UTC corresponde a 2026-06-14 22:00 ART (-03:00)
    await client.post(
        "/eventos",
        json=evento_payload(
            nombre="Noche ART",
            ciudad="Córdoba",
            provincia="Córdoba",
            fecha="2026-06-15T01:00:00Z",
        ),
    )
    await client.post(
        "/eventos",
        json=evento_payload(
            nombre="Otro Día",
            ciudad="Rosario",
            provincia="Santa Fe",
            fecha="2026-06-20T18:00:00-03:00",
        ),
    )
    legacy = Evento(
        owner_id=TEST_OWNER_ID,
        nombre="Legacy Sin Ciudad",
        venue="Salón",
        ciudad=None,
        provincia=None,
        fecha=datetime(2026, 6, 14, 21, 0, tzinfo=timezone.utc),
    )
    Modalidad(nombre="General", tipo="general", precio=500, cupo=10, evento=legacy)
    session.add(legacy)
    await session.commit()

    por_fecha_unica = await client.get(
        "/eventos/catalogo?fecha_desde=2026-06-14&fecha_hasta=2026-06-14"
    )
    assert por_fecha_unica.status_code == 200
    assert {e["nombre"] for e in por_fecha_unica.json()["eventos"]} == {
        "Noche ART",
        "Legacy Sin Ciudad",
    }

    solo_ciudad = await client.get("/eventos/catalogo?ciudad=%20c%C3%B3rdoba%20")
    assert solo_ciudad.status_code == 200
    assert [e["nombre"] for e in solo_ciudad.json()["eventos"]] == ["Noche ART"]

    solo_provincia = await client.get("/eventos/catalogo?provincia=santa%20fe")
    assert solo_provincia.status_code == 200
    assert [e["nombre"] for e in solo_provincia.json()["eventos"]] == ["Otro Día"]

    solo_desde = await client.get("/eventos/catalogo?fecha_desde=2026-06-18")
    assert solo_desde.status_code == 200
    assert [e["nombre"] for e in solo_desde.json()["eventos"]] == ["Otro Día"]

    solo_hasta = await client.get("/eventos/catalogo?fecha_hasta=2026-06-14")
    assert solo_hasta.status_code == 200
    assert {e["nombre"] for e in solo_hasta.json()["eventos"]} == {
        "Noche ART",
        "Legacy Sin Ciudad",
    }

    hasta_max = await client.get("/eventos/catalogo?fecha_hasta=9999-12-31")
    assert hasta_max.status_code == 200
    assert len(hasta_max.json()["eventos"]) == 3


async def test_catalogo_ubicacion_ignora_tildes_sin_confundir_enie(client: AsyncClient):
    for nombre, ciudad, provincia in [
        ("Con tilde", "Córdoba", "Córdoba"),
        ("Sin tilde", "Cordoba", "Cordoba"),
        ("Con eñe", "Cañada", "Santa Fe"),
        ("Sin eñe", "Canada", "Santa Fe"),
    ]:
        response = await client.post(
            "/eventos",
            json=evento_payload(nombre=nombre, ciudad=ciudad, provincia=provincia),
        )
        assert response.status_code == 201

    for params in [
        {"ciudad": "Córdoba", "provincia": "Córdoba"},
        {"ciudad": "cordoba", "provincia": "cordoba"},
        {"ciudad": "CÓRDOBA", "provincia": "cordoba"},
        {"provincia": "Córdoba"},
    ]:
        response = await client.get("/eventos/catalogo", params=params)
        assert response.status_code == 200
        assert {event["nombre"] for event in response.json()["eventos"]} == {
            "Con tilde", "Sin tilde"
        }

    response = await client.get("/eventos/catalogo", params={"ciudad": "Canada"})
    assert [event["nombre"] for event in response.json()["eventos"]] == ["Sin eñe"]


async def test_catalogo_paginacionOrdenYLimites(client: AsyncClient):
    for idx, day in enumerate([25, 10, 15], start=1):
        await client.post(
            "/eventos",
            json=evento_payload(
                nombre=f"Ev {idx}",
                fecha=f"2027-07-{day:02d}T20:00:00-03:00",
            ),
        )

    pag1 = await client.get("/eventos/catalogo?pagina=1&tamano=2")
    assert pag1.status_code == 200
    assert pag1.json()["pagina"] == 1
    assert pag1.json()["total_paginas"] == 2
    assert [e["nombre"] for e in pag1.json()["eventos"]] == ["Ev 2", "Ev 3"]

    pag2 = await client.get("/eventos/catalogo?pagina=2&tamano=2")
    assert pag2.status_code == 200
    assert [e["nombre"] for e in pag2.json()["eventos"]] == ["Ev 1"]

    fuera_rango = await client.get("/eventos/catalogo?pagina=5&tamano=2")
    assert fuera_rango.status_code == 200
    assert fuera_rango.json() == {"eventos": [], "pagina": 5, "total_paginas": 2}

    limite_sup = await client.get("/eventos/catalogo?tamano=500")
    assert limite_sup.status_code == 200
    assert len(limite_sup.json()["eventos"]) == 3


async def test_catalogo_failsWhenParametrosInvalidos(client: AsyncClient):
    cases = [
        "/eventos/catalogo?fecha_desde=2027-06-10&fecha_hasta=2027-06-01",
        "/eventos/catalogo?fecha_desde=2026-01-01&fecha_hasta=2027-01-02",
        "/eventos/catalogo?fecha_desde=no-es-fecha",
        "/eventos/catalogo?pagina=0",
        "/eventos/catalogo?tamano=0",
        "/eventos/catalogo?ciudad=%20%20",
        "/eventos/catalogo?provincia=",
    ]
    for url in cases:
        res = await client.get(url)
        assert res.status_code == 400, url
        assert res.json() == {"detail": "invalid query parameter"}
