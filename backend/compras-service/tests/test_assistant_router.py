import json
from datetime import date, datetime, timedelta
from pathlib import Path
from uuid import UUID
from zoneinfo import ZoneInfo

import pytest
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient, MockTransport, Request, Response

import app.assistant_router as assistant_router
from app.assistant_recommendations import (
    RecommendationAccessDenied,
    RecommendationProviderUnavailable,
)
from app.assistant_store import AssistantStoreUnavailable, QuotaReservation
from app.events_client import EventsCatalogQueryError, EventsClient, EventsServiceError
from app.main import app
from app.ollama_client import (
    AssistantIntent,
    OllamaInvalidResponse,
    OllamaUnavailable,
)

_GET_ASSISTANT_STORE = assistant_router.get_assistant_store
_GET_OLLAMA_CLIENT = assistant_router.get_ollama_client
_GET_EVENTS_CLIENT = assistant_router.get_events_client
_GET_RECOMMENDATION_PROVIDER = assistant_router.get_recommendation_provider


def _contracts_dir(name):
    for parent in Path(__file__).resolve().parents:
        candidate = parent / "contracts" / name
        if candidate.is_dir():
            return candidate
    raise FileNotFoundError(f"shared contracts directory not found: {name}")


def _contract_fixture(name):
    return json.loads((_contracts_dir("assistant") / name).read_text(encoding="utf-8"))


class FakeStore:
    def __init__(self):
        self.conversations = {}
        self.reservations = []
        self.released = []
        self.burst_checks = []
        self.rate_limited = False
        self.model_preference = None

    async def check_burst_limit(self, **kwargs):
        self.burst_checks.append(kwargs)
        if self.rate_limited:
            from app.assistant_store import AssistantRateLimitExceeded

            raise AssistantRateLimitExceeded

    async def reserve_daily_quota(self, **kwargs):
        reservation = QuotaReservation(("counter",), kwargs["now"])
        self.reservations.append(reservation)
        return reservation

    async def release_reservation(self, reservation):
        self.released.append(reservation)

    async def save_conversation(self, conversation_id, owner_id, state):
        self.conversations[conversation_id] = (owner_id, state)

    async def update_conversation(self, conversation_id, owner_id, state):
        current = self.conversations.get(conversation_id)
        if current is None or current[0] != owner_id:
            return False
        self.conversations[conversation_id] = (owner_id, state)
        return True

    async def get_conversation(self, conversation_id, owner_id):
        value = self.conversations.get(conversation_id)
        if value is None or value[0] != owner_id:
            return None
        return value[1]

    async def get_model_preference(self):
        return self.model_preference

    async def set_model_preference(self, model):
        self.model_preference = model

    async def clear_model_if_unchanged(self, model):
        if self.model_preference != model:
            return False
        self.model_preference = None
        return True


class FakeOllama:
    def __init__(self, intent):
        self.intent = intent
        self.calls = []
        self.available_models = ["qwen2.5:3b", "llama3.2:latest"]
        self.selected_model = None

    async def list_models(self):
        return self.available_models

    def with_model(self, model):
        self.selected_model = model
        return self

    async def interpret(self, message, today):
        self.calls.append((message, today))
        if isinstance(self.intent, list):
            return self.intent.pop(0)
        return self.intent


class FakeEvents:
    def __init__(self, result=None, error=None):
        self.result = result or {"eventos": []}
        self.error = error
        self.filters = None
        self.calls = []

    async def listar_catalogo(self, filters, correlation_id):
        self.filters = filters
        self.calls.append((filters, correlation_id))
        if self.error:
            raise self.error
        if "paginas" in self.result:
            return self.result["paginas"][int(filters["pagina"]) - 1]
        return self.result


class FakeRecommendations:
    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error
        self.calls = []

    async def recommend(self, account_id, today, correlation_id):
        self.calls.append((account_id, today, correlation_id))
        if self.error:
            raise self.error
        return self.result


class ExhaustedStore(FakeStore):
    async def reserve_daily_quota(self, **kwargs):
        from app.assistant_store import AssistantQuotaExceeded

        raise AssistantQuotaExceeded


class RateLimitedStore(FakeStore):
    async def check_burst_limit(self, **kwargs):
        from app.assistant_store import AssistantRateLimitExceeded

        raise AssistantRateLimitExceeded


class UnavailableStore(FakeStore):
    async def check_burst_limit(self, **kwargs):
        raise AssistantStoreUnavailable


def _intent(**overrides):
    values = {
        "tipo_consulta": "buscar",
        "texto": None,
        "ciudad": "Córdoba",
        "provincia": "Córdoba",
        "fecha_desde": None,
        "fecha_hasta": None,
        "periodo_relativo": None,
        "tipo_modalidad": None,
    }
    values.update(overrides)
    return AssistantIntent.model_validate(values)


async def _client(monkeypatch, intent, events, store=None, recommendations=None):
    fake_store = store or FakeStore()
    monkeypatch.setitem(
        app.dependency_overrides, _GET_ASSISTANT_STORE, lambda: fake_store
    )
    monkeypatch.setitem(
        app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: FakeOllama(intent)
    )
    monkeypatch.setitem(app.dependency_overrides, _GET_EVENTS_CLIENT, lambda: events)
    monkeypatch.setitem(
        app.dependency_overrides,
        _GET_RECOMMENDATION_PROVIDER,
        lambda: recommendations,
    )
    client = AsyncClient(transport=ASGITransport(app=app), base_url="http://test")
    return client, fake_store


@pytest.mark.asyncio
async def test_model_list_requires_an_authenticated_account(monkeypatch):
    client, _ = await _client(monkeypatch, _intent(), FakeEvents())
    async with client:
        response = await client.get("/asistente/modelos")

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_model_settings_reject_non_admin(monkeypatch):
    async def reject_admin(_token):
        raise HTTPException(status_code=403, detail="forbidden")

    monkeypatch.setattr(assistant_router, "authorized_admin", reject_admin)
    client, store = await _client(monkeypatch, _intent(), FakeEvents())
    async with client:
        response = await client.put(
            "/asistente/modelo",
            headers={"Authorization": "Bearer client-token"},
            json={"modelo": "llama3.2:latest"},
        )
    assert response.status_code == 403
    assert await store.get_model_preference() is None


@pytest.mark.asyncio
async def test_model_list_returns_installed_ollama_models(monkeypatch):
    account_id = UUID("9cc507e0-4f89-4b92-9c69-5c4d71152754")
    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_admin, lambda: account_id
    )
    client, _ = await _client(monkeypatch, _intent(), FakeEvents())

    async with client:
        response = await client.get("/asistente/modelos")

    assert response.status_code == 200
    assert response.json() == {
        "modelos": ["qwen2.5:3b", "llama3.2:latest"],
        "modelo_predeterminado": assistant_router.settings.ollama_model,
        "modelo_seleccionado": None,
    }


@pytest.mark.asyncio
async def test_stale_cleanup_does_not_delete_concurrent_admin_selection(monkeypatch):
    account_id = UUID("9cc507e0-4f89-4b92-9c69-5c4d71152754")
    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_admin, lambda: account_id
    )

    class ConcurrentStore(FakeStore):
        async def clear_model_if_unchanged(self, model):
            self.model_preference = "llama3.2:latest"
            return await super().clear_model_if_unchanged(model)

    store = ConcurrentStore()
    store.model_preference = "removed:latest"
    client, _ = await _client(monkeypatch, _intent(), FakeEvents(), store=store)
    async with client:
        response = await client.get("/asistente/modelos")

    assert response.status_code == 200
    assert response.json()["modelo_seleccionado"] == "llama3.2:latest"
    assert store.model_preference == "llama3.2:latest"


@pytest.mark.asyncio
@pytest.mark.parametrize("authenticated", [False, True])
async def test_global_model_applies_to_guests_and_accounts(monkeypatch, authenticated):
    account_id = UUID("b113f590-e2a5-4e3c-9403-5f638bc500e6")
    if authenticated:
        monkeypatch.setitem(
            app.dependency_overrides,
            assistant_router._current_account,
            lambda: account_id,
        )
    events = FakeEvents()
    ollama = FakeOllama(_intent())
    client, store = await _client(monkeypatch, _intent(), events)
    await store.set_model_preference("llama3.2:latest")
    monkeypatch.setitem(app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: ollama)

    async with client:
        response = await client.post(
            "/asistente/mensajes",
            json={"mensaje": "Eventos en Córdoba"},
        )

    assert response.status_code == 200
    assert ollama.selected_model == "llama3.2:latest"
    assert len(ollama.calls) == 1
    assert len(store.reservations) == 1


@pytest.mark.asyncio
async def test_uninstalled_model_fails_without_interpreting_or_using_quota(monkeypatch):
    account_id = UUID("f2789f68-fb50-4207-b31f-46eb50eead82")
    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_account, lambda: account_id
    )
    ollama = FakeOllama(_intent())
    client, store = await _client(monkeypatch, _intent(), FakeEvents())
    await store.set_model_preference("not-installed:latest")
    monkeypatch.setitem(app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: ollama)

    async with client:
        response = await client.post(
            "/asistente/mensajes",
            json={"mensaje": "Eventos en Córdoba"},
        )

    assert response.status_code == 503
    assert ollama.calls == []
    assert store.reservations == []


@pytest.mark.asyncio
async def test_model_preference_saves_only_installed_models_and_can_reset(monkeypatch):
    account_id = UUID("4ee769b7-fbad-494a-a1ee-d5d12ef1fc27")
    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_admin, lambda: account_id
    )
    client, store = await _client(monkeypatch, _intent(), FakeEvents())

    async with client:
        saved = await client.put(
            "/asistente/modelo", json={"modelo": "llama3.2:latest"}
        )
        invalid = await client.put(
            "/asistente/modelo", json={"modelo": "not-installed:latest"}
        )
        missing = await client.put("/asistente/modelo", json={})
        reset = await client.put("/asistente/modelo", json={"modelo": None})

    assert saved.status_code == 200
    assert saved.json()["modelo_seleccionado"] == "llama3.2:latest"
    assert invalid.status_code == 422
    assert missing.status_code == 400
    assert reset.status_code == 200
    assert reset.json()["modelo_seleccionado"] is None
    assert await store.get_model_preference() is None


@pytest.mark.asyncio
async def test_initial_message_returns_only_catalog_event_cards(monkeypatch):
    request_fixture = _contract_fixture("initial-request.json")
    response_fixture = _contract_fixture("results-response.json")
    events = FakeEvents({"eventos": response_fixture["eventos"]})
    client, store = await _client(monkeypatch, _intent(), events)
    async with client:
        response = await client.post("/asistente/mensajes", json=request_fixture)

    assert response.status_code == 200
    assert response.json() == response_fixture
    assert events.filters["ciudad"] == "Córdoba"
    assert len(store.reservations) == 1
    assert response.cookies.get(assistant_router.DEVICE_COOKIE)


@pytest.mark.asyncio
async def test_guest_recommendation_requests_sign_in_without_quota(monkeypatch):
    provider = FakeRecommendations(_contract_fixture("recommendations-response.json"))
    events = FakeEvents()
    client, store = await _client(
        monkeypatch,
        _intent(tipo_consulta="recomendar"),
        events,
        recommendations=provider,
    )

    async with client:
        response = await client.post(
            "/asistente/mensajes",
            json={"mensaje": "Recomendame eventos según mis compras"},
        )

    assert response.status_code == 200
    assert response.json()["estado"] == "aclaracion"
    assert "iniciá sesión" in response.json()["mensaje"]
    assert provider.calls == []
    assert store.reservations == []
    assert events.calls == []


@pytest.mark.asyncio
async def test_invalid_session_cannot_request_personalized_recommendations(monkeypatch):
    store = FakeStore()
    ollama = FakeOllama(_intent(tipo_consulta="recomendar"))
    events = FakeEvents()
    provider = FakeRecommendations(_contract_fixture("recommendations-response.json"))
    client, _ = await _client(
        monkeypatch,
        _intent(tipo_consulta="recomendar"),
        events,
        store=store,
        recommendations=provider,
    )

    def reject_session():
        raise HTTPException(status_code=401, detail="invalid session")

    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_account, reject_session
    )
    monkeypatch.setitem(app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: ollama)

    async with client:
        response = await client.post(
            "/asistente/mensajes",
            headers={"Authorization": "Bearer invalid-token"},
            json={"mensaje": "Recomendame eventos según mis compras"},
        )

    assert response.status_code == 401
    assert ollama.calls == []
    assert provider.calls == []
    assert store.reservations == []
    assert events.calls == []


@pytest.mark.asyncio
async def test_authenticated_recommendation_uses_verified_account_and_shared_contract(
    monkeypatch,
):
    account_id = UUID("cc881608-9812-46b5-8d23-03d17e7e964e")
    now = datetime(2026, 12, 12, 12, tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"))
    monkeypatch.setattr(assistant_router, "_local_now", lambda: now)
    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_account, lambda: account_id
    )
    provider = FakeRecommendations(_contract_fixture("recommendations-response.json"))
    events = FakeEvents()
    client, store = await _client(
        monkeypatch,
        _intent(tipo_consulta="recomendar"),
        events,
        recommendations=provider,
    )

    async with client:
        response = await client.post(
            "/asistente/mensajes",
            headers={"X-Correlation-Id": "corr-recommendation"},
            json={"mensaje": "Recomendame eventos según mis compras"},
        )

    assert response.status_code == 200
    assert response.json()["estado"] == "resultados"
    assert response.json()["eventos"][0]["lugar"] == "Plaza Central"
    assert provider.calls == [(account_id, now.date(), "corr-recommendation")]
    assert events.calls == []
    assert len(store.reservations) == 1


@pytest.mark.asyncio
async def test_authenticated_recommendation_without_matches_returns_empty_results(
    monkeypatch,
):
    account_id = UUID("04ccf328-7ef7-4586-995f-c6289bb15343")
    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_account, lambda: account_id
    )
    provider = FakeRecommendations({"criterio": "historial", "eventos": []})
    client, store = await _client(
        monkeypatch,
        _intent(tipo_consulta="recomendar"),
        FakeEvents(),
        recommendations=provider,
    )

    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Recomendame eventos"}
        )

    assert response.status_code == 200
    assert response.json()["estado"] == "sin_resultados"
    assert response.json()["eventos"] == []
    assert len(store.reservations) == 1


@pytest.mark.asyncio
async def test_recommendation_provider_authorization_error_is_not_leaked(monkeypatch):
    account_id = UUID("cfae9d42-224b-4e4f-9bf6-85a89d3a21d1")
    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_account, lambda: account_id
    )
    store = FakeStore()
    provider = FakeRecommendations(error=RecommendationAccessDenied())
    client, store = await _client(
        monkeypatch,
        _intent(tipo_consulta="recomendar"),
        FakeEvents(),
        store=store,
        recommendations=provider,
    )

    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Recomendame eventos"}
        )

    assert response.status_code == 403
    assert response.json()["detail"] == "client role required"
    assert store.released == store.reservations


@pytest.mark.asyncio
async def test_recommendation_provider_failure_releases_reserved_quota(monkeypatch):
    account_id = UUID("4af65027-b151-4013-b07e-3d8ec7bbdc12")
    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_account, lambda: account_id
    )
    store = FakeStore()
    provider = FakeRecommendations(error=RecommendationProviderUnavailable())
    client, store = await _client(
        monkeypatch,
        _intent(tipo_consulta="recomendar"),
        FakeEvents(),
        store=store,
        recommendations=provider,
    )

    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Recomendame eventos"}
        )

    assert response.status_code == 503
    assert response.json()["estado"] == "no_disponible"
    assert store.released == store.reservations


@pytest.mark.asyncio
async def test_empty_catalog_returns_no_results(monkeypatch):
    events = FakeEvents({"eventos": [], "pagina": 1, "total_paginas": 0})
    client, store = await _client(monkeypatch, _intent(), events)

    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Eventos en Córdoba"}
        )

    assert response.status_code == 200
    assert response.json()["estado"] == "sin_resultados"
    assert response.json()["eventos"] == []
    assert len(store.reservations) == 1


@pytest.mark.asyncio
async def test_text_and_modality_filters_cover_catalog_pages_and_map_venue(monkeypatch):
    events = FakeEvents(
        {
            "paginas": [
                {
                    "eventos": [
                        {
                            "id": "wrong-modality",
                            "nombre": "Música clásica",
                            "modalidades": [{"nombre": "Platea", "tipo": "numerado"}],
                        }
                    ],
                    "pagina": 1,
                    "total_paginas": 2,
                },
                {
                    "eventos": [
                        {
                            "id": "matching-event",
                            "nombre": "Orquesta sinfónica",
                            "descripcion": "Música clásica en vivo",
                            "venue": "Sala Principal",
                            "modalidades": [{"nombre": "General", "tipo": "general"}],
                        },
                        {
                            "id": "wrong-text",
                            "nombre": "Festival de teatro",
                            "venue": "Teatro Central",
                            "modalidades": [{"nombre": "General", "tipo": "general"}],
                        },
                    ],
                    "pagina": 2,
                    "total_paginas": 2,
                },
            ]
        }
    )
    client, _ = await _client(
        monkeypatch,
        _intent(texto="musica clásica", tipo_modalidad="general"),
        events,
    )

    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Música clásica general en Córdoba"}
        )

    assert response.status_code == 200
    assert [event["id"] for event in response.json()["eventos"]] == ["matching-event"]
    assert response.json()["eventos"][0]["lugar"] == "Sala Principal"
    assert len(events.calls) == 2
    assert events.calls[0][0]["tamano"] == str(assistant_router.CATALOG_PAGE_SIZE)
    assert events.calls[1][0]["pagina"] == "2"


@pytest.mark.asyncio
async def test_weekend_clarification_is_saved_without_daily_quota(monkeypatch):
    now = datetime(2026, 12, 11, 12, tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"))
    monkeypatch.setattr(assistant_router, "_local_now", lambda: now)
    client, store = await _client(
        monkeypatch,
        _intent(periodo_relativo="proximo_fin_de_semana"),
        FakeEvents(),
    )
    async with client:
        response = await client.post(
            "/asistente/mensajes",
            json={"mensaje": "Eventos el próximo fin de semana"},
        )

    assert response.status_code == 200
    body = response.json()
    response_fixture = _contract_fixture("weekend-clarification-response.json")
    body["conversacion_id"] = response_fixture["conversacion_id"]
    assert body == response_fixture
    assert UUID(body["conversacion_id"])
    assert not store.reservations
    assert len(store.conversations) == 1


@pytest.mark.asyncio
async def test_weekend_option_does_not_depend_on_ollama_availability(monkeypatch):
    now = datetime(2026, 12, 11, 12, tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"))
    monkeypatch.setattr(assistant_router, "_local_now", lambda: now)
    ollama = FakeOllama(_intent(periodo_relativo="proximo_fin_de_semana"))
    client, store = await _client(monkeypatch, ollama.intent, FakeEvents())
    monkeypatch.setitem(app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: ollama)
    await store.set_model_preference("llama3.2:latest")
    async with client:
        first = await client.post(
            "/asistente/mensajes", json={"mensaje": "Próximo fin de semana"}
        )

        async def unavailable():
            raise OllamaUnavailable()

        ollama.list_models = unavailable
        second = await client.post(
            "/asistente/mensajes",
            json={
                "conversacion_id": first.json()["conversacion_id"],
                "opcion": "siguiente",
            },
        )
    assert second.status_code == 200
    assert second.json()["estado"] == "sin_resultados"
    assert len(ollama.calls) == 1


@pytest.mark.asyncio
async def test_weekend_choice_request_uses_shared_contract_fixture(monkeypatch):
    now = datetime(2026, 12, 11, 12, tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"))
    monkeypatch.setattr(assistant_router, "_local_now", lambda: now)
    events = FakeEvents()
    client, store = await _client(
        monkeypatch,
        _intent(periodo_relativo="proximo_fin_de_semana"),
        events,
    )
    async with client:
        first = await client.post(
            "/asistente/mensajes",
            json={"mensaje": "Eventos el próximo fin de semana"},
        )
        request_fixture = _contract_fixture("weekend-choice-request.json")
        request_fixture["conversacion_id"] = first.json()["conversacion_id"]
        second = await client.post("/asistente/mensajes", json=request_fixture)

    assert second.status_code == 200
    assert second.json()["estado"] == "sin_resultados"
    assert events.filters["fecha_desde"] == "2026-12-18"
    assert events.filters["fecha_hasta"] == "2026-12-20"
    assert len(store.reservations) == 1


@pytest.mark.asyncio
async def test_weekend_choice_then_location_keeps_selected_dates(monkeypatch):
    now = datetime(2026, 12, 11, 12, tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"))
    monkeypatch.setattr(assistant_router, "_local_now", lambda: now)
    missing_location = _intent(
        ciudad=None, provincia=None, periodo_relativo="proximo_fin_de_semana"
    )
    clarified_location = _intent(ciudad="Córdoba", provincia="Córdoba")
    events = FakeEvents(
        {
            "eventos": [
                {
                    "id": "event-1",
                    "nombre": "Festival",
                    "ciudad": "Córdoba",
                    "provincia": "Córdoba",
                }
            ],
            "pagina": 1,
            "total_paginas": 1,
        }
    )
    client, store = await _client(
        monkeypatch, [missing_location, clarified_location], events
    )

    async with client:
        first = await client.post(
            "/asistente/mensajes",
            json={"mensaje": "Eventos el próximo fin de semana"},
        )
        conversation_id = first.json()["conversacion_id"]
        second = await client.post(
            "/asistente/mensajes",
            json={"conversacion_id": conversation_id, "opcion": "siguiente"},
        )
        pending_state = store.conversations[conversation_id][1]
        third = await client.post(
            "/asistente/mensajes",
            json={"conversacion_id": conversation_id, "mensaje": "Córdoba"},
        )

    assert second.json()["estado"] == "aclaracion"
    assert pending_state["pending"] == "location"
    assert pending_state["intent"]["fecha_desde"] == "2026-12-18"
    assert pending_state["intent"]["fecha_hasta"] == "2026-12-20"
    assert third.status_code == 200
    assert third.json()["estado"] == "resultados"
    assert events.filters["fecha_desde"] == "2026-12-18"
    assert events.filters["fecha_hasta"] == "2026-12-20"
    assert events.filters["ciudad"] == "Córdoba"


@pytest.mark.asyncio
async def test_legacy_conversation_without_query_type_resumes_as_search(monkeypatch):
    now = datetime(2026, 12, 11, 12, tzinfo=ZoneInfo("America/Argentina/Buenos_Aires"))
    monkeypatch.setattr(assistant_router, "_local_now", lambda: now)
    events = FakeEvents()
    client, store = await _client(
        monkeypatch,
        [
            _intent(
                ciudad=None, provincia=None, periodo_relativo="proximo_fin_de_semana"
            ),
            _intent(ciudad="Córdoba", provincia="Córdoba"),
        ],
        events,
    )

    async with client:
        first = await client.post(
            "/asistente/mensajes", json={"mensaje": "Eventos el próximo fin de semana"}
        )
        conversation_id = first.json()["conversacion_id"]
        del store.conversations[conversation_id][1]["intent"]["tipo_consulta"]
        second = await client.post(
            "/asistente/mensajes",
            json={"conversacion_id": conversation_id, "opcion": "siguiente"},
        )
        assert second.status_code == 200
        assert second.json()["estado"] == "aclaracion"
        saved_intent = store.conversations[conversation_id][1]["intent"]
        assert saved_intent["tipo_consulta"] == "buscar"
        third = await client.post(
            "/asistente/mensajes",
            json={"conversacion_id": conversation_id, "mensaje": "Córdoba"},
        )

    assert third.status_code == 200
    assert third.json()["estado"] == "sin_resultados"
    assert events.filters["ciudad"] == "Córdoba"
    assert events.filters["fecha_desde"] == "2026-12-18"
    assert len(store.reservations) == 1


@pytest.mark.asyncio
async def test_catalog_date_limit_returns_guidance_and_releases_quota(monkeypatch):
    store = FakeStore()
    client, store = await _client(
        monkeypatch,
        _intent(),
        FakeEvents(error=EventsCatalogQueryError("invalid catalog filters")),
        store=store,
    )

    async with client:
        response = await client.post(
            "/asistente/mensajes",
            json={"mensaje": "Eventos en Córdoba durante dos años"},
        )

    assert response.status_code == 200
    assert response.json()["estado"] == "aclaracion"
    assert "365 días" in response.json()["mensaje"]
    assert store.released == store.reservations


@pytest.mark.parametrize(
    ("today", "expected_start"),
    [
        (date(2026, 12, 7), date(2026, 12, 11)),
        (date(2026, 12, 10), date(2026, 12, 11)),
        (date(2026, 12, 11), date(2026, 12, 18)),
        (date(2026, 12, 12), date(2026, 12, 18)),
        (date(2026, 12, 13), date(2026, 12, 18)),
        (date(2026, 12, 31), date(2027, 1, 1)),
    ],
)
def test_weekend_date_resolution_uses_argentina_week_boundaries(today, expected_start):
    _, date_range = assistant_router._date_filters(
        _intent(periodo_relativo="proximo_fin_de_semana"), today
    )

    assert date_range == (expected_start, expected_start + timedelta(days=2))


@pytest.mark.parametrize(
    ("today", "expected_labels"),
    [
        (
            date(2026, 12, 11),
            ["Este fin de semana (11/12–13/12)", "El siguiente (18/12–20/12)"],
        ),
        (
            date(2026, 12, 12),
            ["Este fin de semana (11/12–13/12)", "El siguiente (18/12–20/12)"],
        ),
        (
            date(2026, 12, 13),
            ["Este fin de semana (11/12–13/12)", "El siguiente (18/12–20/12)"],
        ),
    ],
)
def test_weekend_clarification_labels_are_stable_friday_through_sunday(
    today, expected_labels
):
    assert [
        option.texto for option in assistant_router._weekend_options(today)
    ] == expected_labels


def test_explicit_date_range_is_preserved():
    start = date(2027, 1, 5)
    end = date(2027, 1, 8)

    _, date_range = assistant_router._date_filters(
        _intent(fecha_desde=start, fecha_hasta=end), date(2026, 12, 31)
    )

    assert date_range == (start, end)


def test_city_capital_suffix_normalizes_for_exact_catalog_filter():
    assert assistant_router._catalog_city_filter("Córdoba capital") == "Córdoba"
    assert assistant_router._catalog_city_filter("  Córdoba  ") == "Córdoba"


@pytest.mark.asyncio
@pytest.mark.parametrize("failure", [OllamaInvalidResponse, OllamaUnavailable])
async def test_ollama_failure_returns_503_without_daily_quota(monkeypatch, failure):
    store = FakeStore()
    client, _ = await _client(monkeypatch, _intent(), FakeEvents(), store=store)

    class FailingOllama:
        async def interpret(self, message, today):
            raise failure("simulated failure")

    monkeypatch.setitem(
        app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: FailingOllama()
    )
    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Eventos en Córdoba"}
        )

    assert response.status_code == 503
    assert response.json()["estado"] == "no_disponible"
    assert store.reservations == []


@pytest.mark.asyncio
async def test_invalid_session_is_rejected_before_model_or_quota(monkeypatch):
    store = FakeStore()
    ollama = FakeOllama(_intent())
    client, _ = await _client(monkeypatch, _intent(), FakeEvents(), store=store)

    def reject_session():
        raise HTTPException(status_code=401, detail="invalid session")

    monkeypatch.setitem(
        app.dependency_overrides, assistant_router._current_account, reject_session
    )
    monkeypatch.setitem(app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: ollama)
    async with client:
        response = await client.post(
            "/asistente/mensajes",
            headers={"Authorization": "Bearer invalid-token"},
            json={"mensaje": "Eventos en Córdoba"},
        )

    assert response.status_code == 401
    assert ollama.calls == []
    assert store.reservations == []


@pytest.mark.asyncio
async def test_location_clarification_continues_original_query(monkeypatch):
    missing_location = _intent(ciudad=None, provincia=None, texto="música")
    clarified_location = _intent(ciudad="Córdoba", provincia="Córdoba")
    events = FakeEvents(
        {
            "eventos": [
                {
                    "id": "event-1",
                    "nombre": "Festival",
                    "descripcion": "Música en vivo",
                }
            ]
        }
    )
    client, store = await _client(
        monkeypatch,
        [missing_location, clarified_location],
        events,
    )
    async with client:
        first = await client.post(
            "/asistente/mensajes", json={"mensaje": "Eventos de música próximamente"}
        )
        assert not store.reservations
        conversation_id = first.json()["conversacion_id"]
        second = await client.post(
            "/asistente/mensajes",
            json={"conversacion_id": conversation_id, "mensaje": "Córdoba"},
        )

    assert first.json()["estado"] == "aclaracion"
    assert len(store.reservations) == 1
    assert second.status_code == 200
    assert second.json()["estado"] == "resultados"
    assert events.filters["ciudad"] == "Córdoba"


@pytest.mark.asyncio
async def test_catalog_failure_releases_reserved_daily_quota(monkeypatch):
    store = FakeStore()
    client, store = await _client(
        monkeypatch,
        _intent(),
        FakeEvents(error=EventsServiceError("offline")),
        store=store,
    )
    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Eventos en Córdoba"}
        )

    assert response.status_code == 503
    assert response.json()["estado"] == "no_disponible"
    assert len(store.reservations) == 1
    assert store.released == store.reservations


@pytest.mark.asyncio
async def test_clarification_rejects_conversation_owned_by_another_device(monkeypatch):
    store = FakeStore()
    client, _ = await _client(monkeypatch, _intent(), FakeEvents(), store=store)
    async with client:
        response = await client.post(
            "/asistente/mensajes",
            json={
                "conversacion_id": "c7519994-5591-4a55-b83d-2a76bb7e95cf",
                "opcion": "actual",
            },
        )

    assert response.status_code == 404
    assert response.json()["detail"] == "conversation not found"


@pytest.mark.asyncio
async def test_request_requires_exactly_one_message_shape(monkeypatch):
    client, _ = await _client(monkeypatch, _intent(), FakeEvents())
    async with client:
        response = await client.post("/asistente/mensajes", json={})

    assert response.status_code == 400


@pytest.mark.asyncio
async def test_quota_exhaustion_returns_429_without_catalog_request(monkeypatch):
    events = FakeEvents()
    client, _ = await _client(monkeypatch, _intent(), events, store=ExhaustedStore())
    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Eventos en Córdoba"}
        )

    assert response.status_code == 429
    assert response.json()["estado"] == "cuota_agotada"
    assert "reinicia_en" in response.json()
    assert events.filters is None


@pytest.mark.asyncio
async def test_burst_limit_rejects_before_calling_ollama(monkeypatch):
    ollama = FakeOllama(_intent())
    client, _ = await _client(
        monkeypatch,
        _intent(),
        FakeEvents(),
        store=RateLimitedStore(),
    )
    monkeypatch.setitem(app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: ollama)
    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Eventos en Córdoba"}
        )

    assert response.status_code == 429
    assert response.json()["estado"] == "limite_frecuencia"
    assert not ollama.calls


@pytest.mark.asyncio
async def test_redis_failure_returns_503_before_model_or_catalog(monkeypatch):
    ollama = FakeOllama(_intent())
    events = FakeEvents()
    client, _ = await _client(
        monkeypatch,
        _intent(),
        events,
        store=UnavailableStore(),
    )
    monkeypatch.setitem(app.dependency_overrides, _GET_OLLAMA_CLIENT, lambda: ollama)
    async with client:
        response = await client.post(
            "/asistente/mensajes", json={"mensaje": "Eventos en Córdoba"}
        )

    assert response.status_code == 503
    assert response.json()["estado"] == "no_disponible"
    assert ollama.calls == []
    assert events.filters is None


@pytest.mark.asyncio
async def test_events_client_requests_catalog_with_filters_and_correlation_id():
    requests = []

    def handler(request: Request) -> Response:
        requests.append(request)
        return Response(200, json={"eventos": [], "pagina": 1, "total_paginas": 0})

    events = EventsClient(
        "http://events",
        timeout=1,
        transport=MockTransport(handler),
    )

    data = await events.listar_catalogo(
        {"ciudad": "Córdoba", "fecha_desde": "2026-12-11"}, "correlation-123"
    )

    assert data["eventos"] == []
    assert requests[0].url.path == "/eventos/catalogo"
    assert requests[0].url.params["ciudad"] == "Córdoba"
    assert requests[0].headers["X-Correlation-Id"] == "correlation-123"


@pytest.mark.asyncio
async def test_events_client_preserves_invalid_catalog_filter_as_specific_error():
    events = EventsClient(
        "http://events",
        timeout=1,
        transport=MockTransport(
            lambda request: Response(400, json={"detail": "invalid query parameter"})
        ),
    )

    with pytest.raises(EventsCatalogQueryError):
        await events.listar_catalogo(
            {"fecha_desde": "2026-01-01", "fecha_hasta": "2027-01-02"},
            "correlation-123",
        )
