import uuid

import httpx
import pytest

from app.events_client import EventsClient


@pytest.mark.asyncio
async def test_events_client_envia_headers_de_servicio_en_reservas():
    captured_headers: list[tuple[str, dict[str, str]]] = []
    reserva_id = uuid.uuid4()

    def handler(request: httpx.Request) -> httpx.Response:
        captured_headers.append((request.method, dict(request.headers)))
        if request.method == "POST" and request.url.path.endswith("/reservas"):
            return httpx.Response(201, json={"reserva_id": str(reserva_id)})
        return httpx.Response(200, json={"status": "ok"})

    client = EventsClient(
        base_url="http://events-service:8000",
        timeout=1.0,
        transport=httpx.MockTransport(handler),
        service_id="purchases",
        service_token="secret-token",
    )

    evento_id = uuid.uuid4()
    modalidad_id = uuid.uuid4()

    created = await client.reservar_entrada(
        evento_id, modalidad_id, idempotency_key="k1", correlation_id="c1"
    )
    assert created == reserva_id
    assert await client.confirmar_reserva(
        evento_id, modalidad_id, reserva_id, correlation_id="c2"
    )
    assert await client.liberar_reserva(
        evento_id, modalidad_id, reserva_id, correlation_id="c3"
    )

    assert len(captured_headers) == 3
    for _method, headers in captured_headers:
        assert headers.get("x-service-id") == "purchases"
        assert headers.get("x-service-token") == "secret-token"
