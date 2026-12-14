import uuid
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi import HTTPException, Request

import app.assistant_recommendations as adapter
import app.assistant_router as assistant
from app.events_client import EventsClient, get_events_client
from app.main import app
from app.models import PreferenciaCliente
from tests.test_assistant_router import (
    FakeEvents,
    FakeOllama,
    FakeStore,
    _client,
    _intent,
)


@pytest.mark.asyncio
async def test_real_recommendations_use_only_authenticated_customers_preferences(
    client, session_factory, monkeypatch
):
    first, second = uuid.uuid4(), uuid.uuid4()
    async with session_factory() as session:
        session.add_all(
            [
                PreferenciaCliente(cliente_id=first, texto="Jazz"),
                PreferenciaCliente(cliente_id=second, texto="Rock"),
            ]
        )
        await session.commit()

    events = [
        {
            "id": str(uuid.uuid4()),
            "nombre": name,
            "ciudad": "Rosario",
            "provincia": "Santa Fe",
            "venue": "Sala",
            "fecha": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(),
            "modalidades": [
                {"id": str(uuid.uuid4()), "nombre": "General", "tipo": "general"}
            ],
        }
        for name in ("Jazz", "Rock")
    ]

    def handle(request):
        if request.url.path == "/eventos/catalogo":
            return httpx.Response(200, json={"eventos": events, "total_paginas": 1})
        return httpx.Response(200, json={"disponibles": 10})

    async def account(request: Request):
        return {"Bearer first": first, "Bearer second": second}.get(
            request.headers.get("authorization")
        )

    async def customer(token):
        return {"first": first, "second": second}[token]

    monkeypatch.setattr(adapter, "authorized_customer", customer)
    monkeypatch.setitem(app.dependency_overrides, assistant._current_account, account)
    monkeypatch.setitem(
        app.dependency_overrides, assistant.get_assistant_store, lambda: FakeStore()
    )
    monkeypatch.setitem(
        app.dependency_overrides,
        assistant.get_ollama_client,
        lambda: FakeOllama(_intent(tipo_consulta="recomendar")),
    )
    monkeypatch.setitem(
        app.dependency_overrides,
        get_events_client,
        lambda: EventsClient("http://events", 1, transport=httpx.MockTransport(handle)),
    )

    for token, expected in (("first", "Jazz"), ("second", "Rock")):
        response = await client.post(
            "/asistente/mensajes",
            headers={"Authorization": f"Bearer {token}"},
            json={"mensaje": "Recomendame eventos"},
        )
        assert response.status_code == 200
        assert response.json()["eventos"][0]["nombre"] == expected
        assert "preferencias" in response.json()["mensaje"]


@pytest.mark.asyncio
@pytest.mark.parametrize("status", [401, 403, 503])
async def test_provider_denies_invalid_roles_and_releases_reserved_quota(
    monkeypatch, status
):
    account_id = uuid.uuid4()
    store = FakeStore()
    client, _ = await _client(
        monkeypatch, _intent(tipo_consulta="recomendar"), FakeEvents(), store=store
    )
    monkeypatch.delitem(app.dependency_overrides, assistant.get_recommendation_provider)
    monkeypatch.setitem(
        app.dependency_overrides, assistant._current_account, lambda: account_id
    )
    monkeypatch.setitem(
        app.dependency_overrides, assistant.get_session, lambda: object()
    )

    async def reject(_token):
        raise HTTPException(status_code=status)

    monkeypatch.setattr(adapter, "authorized_customer", reject)
    async with client:
        response = await client.post(
            "/asistente/mensajes",
            headers={"Authorization": "Bearer test"},
            json={"mensaje": "Recomendame eventos"},
        )
    assert response.status_code == status
    assert store.released == store.reservations


@pytest.mark.asyncio
async def test_real_provider_releases_quota_when_events_is_unavailable(
    client, monkeypatch
):
    account_id = uuid.uuid4()
    store = FakeStore()

    async def customer(_token):
        return account_id

    monkeypatch.setattr(adapter, "authorized_customer", customer)
    monkeypatch.setitem(
        app.dependency_overrides, assistant._current_account, lambda: account_id
    )
    monkeypatch.setitem(
        app.dependency_overrides, assistant.get_assistant_store, lambda: store
    )
    monkeypatch.setitem(
        app.dependency_overrides,
        assistant.get_ollama_client,
        lambda: FakeOllama(_intent(tipo_consulta="recomendar")),
    )
    monkeypatch.setitem(
        app.dependency_overrides,
        get_events_client,
        lambda: EventsClient(
            "http://events",
            1,
            transport=httpx.MockTransport(lambda _: httpx.Response(503)),
        ),
    )
    response = await client.post(
        "/asistente/mensajes",
        headers={"Authorization": "Bearer client"},
        json={"mensaje": "Recomendame eventos"},
    )
    assert response.status_code == 503
    assert response.json()["estado"] == "no_disponible"
    assert store.released == store.reservations
