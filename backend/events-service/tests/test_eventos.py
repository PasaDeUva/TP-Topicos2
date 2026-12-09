import json
import uuid
from datetime import datetime, timezone

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Asiento, Evento, Modalidad, Sector
from tests.conftest import TEST_OWNER_ID, evento_payload

# ---------------------------------------------------------------------------
# POST /eventos — Alta
# ---------------------------------------------------------------------------


async def test_crear_evento_success(client: AsyncClient):
    payload = evento_payload()

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 201
    data = response.json()
    assert data["nombre"] == payload["nombre"]
    assert data["activo"] is True
    assert len(data["modalidades"]) == 1
    assert data["modalidades"][0]["tipo"] == "general"
    assert uuid.UUID(data["id"])


async def test_crear_evento_failsWhenNombreFaltante(client: AsyncClient):
    payload = evento_payload()
    del payload["nombre"]

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


async def test_crear_evento_failsWhenNombreVacio(client: AsyncClient):
    payload = evento_payload(nombre="")

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


async def test_crear_evento_failsWhenNombreDemasiadoLargo(client: AsyncClient):
    payload = evento_payload(nombre="A" * 256)

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


async def test_crear_evento_failsWhenTipoInvalido(client: AsyncClient):
    payload = evento_payload(modalidades=[{"nombre": "VIP", "tipo": "invalido"}])

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


async def test_crear_evento_failsWhenSinModalidades(client: AsyncClient):
    payload = evento_payload(modalidades=[])

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


async def test_crear_evento_failsWhenModalidadNombreDemasiadoLargo(
    client: AsyncClient,
):
    payload = evento_payload(
        modalidades=[
            {"nombre": "M" * 101, "tipo": "general", "precio": "100.00", "cupo": 10}
        ]
    )

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


async def test_crear_evento_failsWhenFechaSinTimezone(client: AsyncClient):
    payload = evento_payload(fecha="2027-03-20T18:00:00")

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


# ---------------------------------------------------------------------------
# GET /eventos — Listado
# ---------------------------------------------------------------------------


async def test_listar_eventos_success(client: AsyncClient):
    await client.post("/eventos", json=evento_payload(nombre="Evento A"))
    await client.post("/eventos", json=evento_payload(nombre="Evento B"))

    response = await client.get("/eventos")

    assert response.status_code == 200
    nombres = [e["nombre"] for e in response.json()]
    assert "Evento A" in nombres
    assert "Evento B" in nombres


async def test_listar_eventos_incluyeInactivos(client: AsyncClient):
    # Crea un evento y lo da de baja
    r = await client.post("/eventos", json=evento_payload(nombre="Para Baja"))
    evento_id = r.json()["id"]
    await client.delete(f"/eventos/{evento_id}")

    response = await client.get("/eventos")

    assert response.status_code == 200
    todos = {e["id"]: e for e in response.json()}
    assert evento_id in todos
    assert todos[evento_id]["activo"] is False


async def test_listar_eventos_ordenDeterminista(client: AsyncClient):
    await client.post("/eventos", json=evento_payload(nombre="Primero"))
    await client.post("/eventos", json=evento_payload(nombre="Segundo"))

    response = await client.get("/eventos")

    assert response.status_code == 200
    eventos = response.json()
    assert len(eventos) >= 2
    for i in range(len(eventos) - 1):
        assert eventos[i]["creado_en"] <= eventos[i + 1]["creado_en"]


# ---------------------------------------------------------------------------
# GET /eventos/{id} — Detalle
# ---------------------------------------------------------------------------


async def test_obtener_evento_success(client: AsyncClient):
    r = await client.post("/eventos", json=evento_payload())
    evento_id = r.json()["id"]

    response = await client.get(f"/eventos/{evento_id}")

    assert response.status_code == 200
    assert response.json()["id"] == evento_id
    assert len(response.json()["modalidades"]) == 1


async def test_obtener_evento_failsWhenNoExiste(client: AsyncClient):
    response = await client.get(f"/eventos/{uuid.uuid4()}")

    assert response.status_code == 404


async def test_obtener_evento_failsWhenUUIDInvalido(client: AsyncClient):
    response = await client.get("/eventos/no-es-un-uuid")

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid path parameter"}


# ---------------------------------------------------------------------------
# PUT /eventos/{id} — Edición completa
# ---------------------------------------------------------------------------


async def test_editar_evento_success(client: AsyncClient):
    r = await client.post(
        "/eventos",
        json=evento_payload(
            nombre="Original",
            modalidades=[
                {
                    "nombre": "Campo",
                    "tipo": "general",
                    "precio": "1500.00",
                    "cupo": 50,
                }
            ],
        ),
    )
    evento_id = r.json()["id"]

    nuevo_payload = evento_payload(
        nombre="Actualizado",
        modalidades=[
            {
                "nombre": "Platea",
                "tipo": "numerado",
                "sectores": [
                    {
                        "nombre": "Sector A",
                        "precio": "2500.00",
                        "asientos": [
                            {"fila": "1", "numero": 1},
                            {"fila": "1", "numero": 2},
                        ],
                    }
                ],
            },
        ],
    )
    response = await client.put(f"/eventos/{evento_id}", json=nuevo_payload)

    assert response.status_code == 200
    data = response.json()
    assert data["nombre"] == "Actualizado"
    assert len(data["modalidades"]) == 1
    assert data["modalidades"][0]["tipo"] == "numerado"
    assert len(data["modalidades"][0]["sectores"]) == 1
    assert len(data["modalidades"][0]["sectores"][0]["asientos"]) == 2


async def test_editar_evento_preservaModalidadPorId(client: AsyncClient):
    r = await client.post(
        "/eventos",
        json=evento_payload(
            nombre="Original",
            modalidades=[
                {
                    "nombre": "Campo",
                    "tipo": "general",
                    "precio": "1000.00",
                    "cupo": 20,
                }
            ],
        ),
    )
    evento_id = r.json()["id"]
    modalidad_id = r.json()["modalidades"][0]["id"]

    nuevo_payload = evento_payload(
        nombre="Editado",
        modalidades=[
            {
                "id": modalidad_id,
                "nombre": "Campo VIP",
                "tipo": "general",
                "precio": "1200.00",
                "cupo": 25,
            }
        ],
    )
    response = await client.put(f"/eventos/{evento_id}", json=nuevo_payload)
    assert response.status_code == 200
    data = response.json()
    assert data["modalidades"][0]["id"] == modalidad_id
    assert data["modalidades"][0]["nombre"] == "Campo VIP"
    assert float(data["modalidades"][0]["precio"]) == 1200.00
    assert data["modalidades"][0]["cupo"] == 25


async def test_editar_evento_failsWhenModalidadOmitidaTieneReservas(
    client: AsyncClient,
):
    r = await client.post(
        "/eventos",
        json=evento_payload(
            modalidades=[
                {
                    "nombre": "General",
                    "tipo": "general",
                    "precio": "500.00",
                    "cupo": 10,
                }
            ]
        ),
    )
    evento_id = r.json()["id"]
    modalidad_id = r.json()["modalidades"][0]["id"]

    # Crear una reserva en esa modalidad
    r_res = await client.post(
        f"/eventos/{evento_id}/modalidades/{modalidad_id}/reservas"
    )
    assert r_res.status_code == 201

    # Intentar editar el evento omitiendo la modalidad con reservas
    nuevo_payload = evento_payload(
        modalidades=[
            {
                "nombre": "Nueva General",
                "tipo": "general",
                "precio": "600.00",
                "cupo": 15,
            }
        ]
    )
    response = await client.put(f"/eventos/{evento_id}", json=nuevo_payload)
    assert response.status_code == 409
    assert "reservas" in response.json()["detail"]


async def test_editar_evento_failsWhenNoExiste(client: AsyncClient):
    response = await client.put(f"/eventos/{uuid.uuid4()}", json=evento_payload())

    assert response.status_code == 404


async def test_editar_evento_failsWhenNombreFaltante(client: AsyncClient):
    r = await client.post("/eventos", json=evento_payload())
    evento_id = r.json()["id"]

    payload = evento_payload()
    del payload["nombre"]
    response = await client.put(f"/eventos/{evento_id}", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


# ---------------------------------------------------------------------------
# DELETE /eventos/{id} — Baja lógica
# ---------------------------------------------------------------------------


async def test_eliminar_evento_success(client: AsyncClient):
    r = await client.post("/eventos", json=evento_payload())
    evento_id = r.json()["id"]

    response = await client.delete(f"/eventos/{evento_id}")

    assert response.status_code == 200
    assert response.json()["activo"] is False
    # Verificar que el registro sigue en la DB
    get_resp = await client.get(f"/eventos/{evento_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["activo"] is False


async def test_eliminar_evento_failsWhenNoExiste(client: AsyncClient):
    response = await client.delete(f"/eventos/{uuid.uuid4()}")

    assert response.status_code == 404


# ---------------------------------------------------------------------------
# Bitácora HTTP
# ---------------------------------------------------------------------------


async def test_bitacora_propagaCorrelationId(client: AsyncClient):
    correlation_id = str(uuid.uuid4())

    response = await client.get(
        "/eventos", headers={"X-Correlation-Id": correlation_id}
    )

    assert response.status_code == 200
    assert response.headers.get("x-correlation-id") == correlation_id


async def test_bitacora_registraError500(client: AsyncClient, capsys):
    correlation_id = str(uuid.uuid4())

    async def _failing_get_session():
        raise RuntimeError("database connection failed")
        yield

    from app.database import get_session
    from app.main import app

    app.dependency_overrides[get_session] = _failing_get_session

    try:
        response = await client.get(
            "/eventos", headers={"X-Correlation-Id": correlation_id}
        )
        assert response.status_code == 500
        assert response.headers.get("x-correlation-id") == correlation_id
        assert response.json() == {"detail": "internal server error"}

        captured = capsys.readouterr()
        assert correlation_id in captured.out
        assert '"status_code": 500' in captured.out
    finally:
        app.dependency_overrides.clear()


def test_config_reserva_ttl_minutes_default():
    from app.config import Settings

    cfg = Settings()
    assert cfg.reserva_ttl_minutes == 10


async def test_editar_evento_failsWhenCambioDeTipo(client: AsyncClient):
    created = await client.post("/eventos", json=evento_payload())
    event_id = created.json()["id"]
    mod_id = created.json()["modalidades"][0]["id"]

    # Intentar cambiar de general a numerado con el mismo id
    payload = evento_payload(
        modalidades=[
            {
                "id": mod_id,
                "nombre": "Plateado",
                "tipo": "numerado",
                "sectores": [
                    {
                        "nombre": "Sector A",
                        "precio": "2500.00",
                        "asientos": [{"fila": "1", "numero": 1}],
                    }
                ],
            }
        ]
    )
    response = await client.put(f"/eventos/{event_id}", json=payload)
    assert response.status_code == 400
    assert "no se permite cambiar el tipo" in response.json()["detail"]


async def test_editar_evento_actualizaPrecioSectorNumerado(client: AsyncClient):
    payload_creacion = evento_payload(
        modalidades=[
            {
                "nombre": "Numerada",
                "tipo": "numerado",
                "sectores": [
                    {
                        "nombre": "Sector VIP",
                        "precio": "3000.00",
                        "asientos": [{"fila": "A", "numero": 1}],
                    }
                ],
            }
        ]
    )
    created = await client.post("/eventos", json=payload_creacion)
    assert created.status_code == 201
    event_id = created.json()["id"]
    mod_id = created.json()["modalidades"][0]["id"]

    # Editar actualizando el precio del sector
    payload_edicion = evento_payload(
        modalidades=[
            {
                "id": mod_id,
                "nombre": "Numerada Modificada",
                "tipo": "numerado",
                "sectores": [
                    {
                        "nombre": "Sector VIP",
                        "precio": "4500.00",
                        "asientos": [{"fila": "A", "numero": 1}],
                    }
                ],
            }
        ]
    )
    response = await client.put(f"/eventos/{event_id}", json=payload_edicion)
    assert response.status_code == 200
    mod_actualizada = response.json()["modalidades"][0]
    assert mod_actualizada["nombre"] == "Numerada Modificada"
    assert mod_actualizada["sectores"][0]["precio"] == "4500.00"


async def test_crear_evento_failsWhenAsientosDuplicadosEnSector(client: AsyncClient):
    payload = evento_payload(
        modalidades=[
            {
                "nombre": "Numerada",
                "tipo": "numerado",
                "sectores": [
                    {
                        "nombre": "Sector Colision",
                        "precio": "1000.00",
                        "asientos": [
                            {"fila": "1", "numero": 1},
                            {"fila": "1", "numero": 1},
                        ],
                    }
                ],
            }
        ]
    )
    response = await client.post("/eventos", json=payload)
    assert response.status_code == 400
    assert response.json()["detail"] == "invalid body"


async def test_metrics_endpoint_exposes_prometheus_metrics(client: AsyncClient, capsys):
    correlation_id = str(uuid.uuid4())
    eventos_response = await client.get(
        "/eventos", headers={"X-Correlation-Id": correlation_id}
    )
    await client.get("/metrics")
    metrics_response = await client.get("/metrics")

    assert eventos_response.status_code == 200
    assert eventos_response.headers.get("x-correlation-id") == correlation_id
    assert metrics_response.status_code == 200
    assert "http_requests_total" in metrics_response.text
    assert "http_request_duration_seconds" in metrics_response.text
    assert 'handler="/metrics"' not in metrics_response.text
    assert 'handler="/eventos"' in metrics_response.text
    first_record = json.loads(capsys.readouterr().out.strip().splitlines()[0])
    assert first_record["path"] == "/eventos"
    assert first_record["correlation_id"] == correlation_id


async def test_crear_evento_conUbicacionEImagen_success(client: AsyncClient):
    payload = evento_payload(
        ciudad="Córdoba",
        provincia="Córdoba",
        imagen_url="https://example.com/evento.jpg",
    )

    response = await client.post("/eventos", json=payload)

    assert response.status_code == 201
    data = response.json()
    assert data["ciudad"] == "Córdoba"
    assert data["provincia"] == "Córdoba"
    assert data["imagen_url"] == "https://example.com/evento.jpg"


async def test_crear_evento_failsWhenCiudadFaltanteOEnBlanco(client: AsyncClient):
    sin_ciudad = evento_payload()
    del sin_ciudad["ciudad"]
    res_missing = await client.post("/eventos", json=sin_ciudad)
    res_blank = await client.post("/eventos", json=evento_payload(ciudad="   "))

    assert res_missing.status_code == 400
    assert res_missing.json() == {"detail": "invalid body"}
    assert res_blank.status_code == 400
    assert res_blank.json() == {"detail": "invalid body"}


async def test_crear_evento_failsWhenProvinciaFaltanteOEnBlanco(client: AsyncClient):
    sin_prov = evento_payload()
    del sin_prov["provincia"]
    res_missing = await client.post("/eventos", json=sin_prov)
    res_blank = await client.post("/eventos", json=evento_payload(provincia=" "))

    assert res_missing.status_code == 400
    assert res_missing.json() == {"detail": "invalid body"}
    assert res_blank.status_code == 400
    assert res_blank.json() == {"detail": "invalid body"}


async def test_crear_evento_failsWhenImagenUrlInvalida(client: AsyncClient):
    res_scheme = await client.post(
        "/eventos", json=evento_payload(imagen_url="ftp://example.com/img.png")
    )
    res_long = await client.post(
        "/eventos",
        json=evento_payload(imagen_url="https://example.com/" + ("a" * 490)),
    )

    assert res_scheme.status_code == 400
    assert res_scheme.json() == {"detail": "invalid body"}
    assert res_long.status_code == 400
    assert res_long.json() == {"detail": "invalid body"}


async def test_evento_legacySinUbicacion_consultaYEdicion(
    client: AsyncClient, session: AsyncSession
):
    legacy = Evento(
        owner_id=TEST_OWNER_ID,
        nombre="Recital Legacy",
        descripcion="Previo a ubicación",
        venue="Teatro Viejo",
        ciudad=None,
        provincia=None,
        imagen_url=None,
        fecha=datetime(2027, 4, 10, 22, 0, tzinfo=timezone.utc),
    )
    mod = Modalidad(
        nombre="General", tipo="general", precio=1000, cupo=50, evento=legacy
    )
    sec_mod = Modalidad(nombre="Platea", tipo="numerado", evento=legacy)
    sec = Sector(nombre="A", precio=2000, modalidad=sec_mod)
    Asiento(fila="1", numero=1, estado="libre", sector=sec)
    session.add(legacy)
    await session.commit()

    detalle = await client.get(f"/eventos/{legacy.id}")
    assert detalle.status_code == 200
    assert detalle.json()["ciudad"] is None
    assert detalle.json()["provincia"] is None

    sin_ubicacion = {
        "nombre": "Recital Legacy Editado",
        "venue": "Teatro Viejo",
        "fecha": "2027-04-10T22:00:00Z",
        "modalidades": [
            {
                "id": str(mod.id),
                "nombre": "General",
                "tipo": "general",
                "precio": "1200.00",
                "cupo": 50,
            }
        ],
    }
    res_preserve = await client.put(f"/eventos/{legacy.id}", json=sin_ubicacion)
    assert res_preserve.status_code == 200
    assert res_preserve.json()["ciudad"] is None
    assert res_preserve.json()["provincia"] is None

    res_partial = await client.put(
        f"/eventos/{legacy.id}", json={**sin_ubicacion, "ciudad": "Rosario"}
    )
    assert res_partial.status_code == 400
    assert res_partial.json() == {"detail": "invalid body"}

    res_complete = await client.put(
        f"/eventos/{legacy.id}",
        json={**sin_ubicacion, "ciudad": "Rosario", "provincia": "Santa Fe"},
    )
    assert res_complete.status_code == 200
    assert res_complete.json()["ciudad"] == "Rosario"
    assert res_complete.json()["provincia"] == "Santa Fe"


async def test_editar_evento_failsWhenOmitenUbicacionExistente(client: AsyncClient):
    created = await client.post("/eventos", json=evento_payload())
    evento_id = created.json()["id"]
    payload = evento_payload()
    del payload["ciudad"]
    del payload["provincia"]

    response = await client.put(f"/eventos/{evento_id}", json=payload)

    assert response.status_code == 400
    assert response.json() == {"detail": "invalid body"}


