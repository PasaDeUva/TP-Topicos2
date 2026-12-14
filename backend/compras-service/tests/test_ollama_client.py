import json
from datetime import date

import httpx
import pytest

from app.ollama_client import (
    AssistantIntent,
    OllamaClient,
    OllamaConfigurationError,
    OllamaInvalidResponse,
    OllamaUnavailable,
)


def _intent_json(**overrides):
    value = {
        "tipo_consulta": "buscar",
        "texto": None,
        "ciudad": "Córdoba capital",
        "provincia": "Córdoba",
        "fecha_desde": None,
        "fecha_hasta": None,
        "periodo_relativo": "proximo_fin_de_semana",
        "tipo_modalidad": None,
    }
    value.update(overrides)
    return json.dumps(value)


@pytest.mark.asyncio
async def test_interpret_sends_schema_and_validates_intent():
    received = []

    def handler(request: httpx.Request) -> httpx.Response:
        payload = json.loads(request.content)
        received.append(payload)
        return httpx.Response(
            200,
            json={"message": {"content": _intent_json()}},
        )

    client = OllamaClient(
        "http://ollama:11434",
        "llama3.2:latest",
        transport=httpx.MockTransport(handler),
    )

    intent = await client.interpret(
        "¿Qué hay el próximo fin de semana en Córdoba?", date(2026, 12, 10)
    )

    assert intent.ciudad == "Córdoba capital"
    assert intent.tipo_consulta == "buscar"
    assert intent.periodo_relativo == "proximo_fin_de_semana"
    assert received[0]["model"] == "llama3.2:latest"
    assert received[0]["stream"] is False
    assert received[0]["format"]["type"] == "object"
    assert "2026-12-10" in received[0]["messages"][0]["content"]
    assert received[0]["messages"][-1]["content"].startswith("¿Qué hay")
    assert "nunca cadenas vacías" in received[0]["messages"][0]["content"]
    assert (
        received[0]["messages"][1]["content"]
        == "Teatro en Rosario el 18 de enero de 2027."
    )


@pytest.mark.asyncio
async def test_list_models_returns_sorted_installed_model_names():
    requests = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(
            200,
            json={
                "models": [
                    {"name": "llama3.2:latest"},
                    {"name": "qwen2.5:3b"},
                    {"model": "missing-name"},
                ]
            },
        )

    client = OllamaClient(
        "http://ollama:11434",
        "qwen2.5:3b",
        transport=httpx.MockTransport(handler),
    )

    assert await client.list_models() == ["llama3.2:latest", "qwen2.5:3b"]
    assert requests[0].method == "GET"
    assert requests[0].url.path == "/api/tags"


@pytest.mark.asyncio
async def test_list_models_maps_unavailable_and_malformed_responses():
    unavailable = OllamaClient(
        "http://ollama:11434",
        "qwen2.5:3b",
        transport=httpx.MockTransport(
            lambda request: (_ for _ in ()).throw(
                httpx.ConnectError("offline", request=request)
            )
        ),
    )
    malformed = OllamaClient(
        "http://ollama:11434",
        "qwen2.5:3b",
        transport=httpx.MockTransport(
            lambda _: httpx.Response(200, json={"models": {}})
        ),
    )

    with pytest.raises(OllamaUnavailable):
        await unavailable.list_models()
    with pytest.raises(OllamaInvalidResponse):
        await malformed.list_models()


def test_with_model_copies_connection_settings_with_selected_tag():
    client = OllamaClient("http://ollama:11434/", "qwen2.5:3b", timeout_seconds=12)

    selected = client.with_model("llama3.2:latest")

    assert selected is not client
    assert selected._base_url == "http://ollama:11434"
    assert selected._model == "llama3.2:latest"
    assert selected._timeout_seconds == 12


@pytest.mark.asyncio
async def test_interpret_classifies_explicit_personal_recommendation_request():
    client = OllamaClient(
        "http://ollama:11434",
        "qwen2.5:3b",
        transport=httpx.MockTransport(
            lambda request: httpx.Response(
                200,
                json={
                    "message": {
                        "content": _intent_json(
                            tipo_consulta="recomendar",
                            ciudad=None,
                            provincia=None,
                            periodo_relativo=None,
                        )
                    }
                },
            )
        ),
    )

    intent = await client.interpret(
        "Recomendame eventos según mis compras", date(2026, 12, 12)
    )

    assert intent.tipo_consulta == "recomendar"


def test_intent_normalizes_empty_optional_filters_to_null():
    intent = AssistantIntent.model_validate(
        {
            "tipo_consulta": "buscar",
            "texto": "",
            "ciudad": "",
            "provincia": "",
            "fecha_desde": None,
            "fecha_hasta": None,
            "periodo_relativo": "",
            "tipo_modalidad": "",
        }
    )

    assert intent.ciudad is None
    assert intent.provincia is None
    assert intent.periodo_relativo is None
    assert intent.tipo_modalidad is None


@pytest.mark.asyncio
async def test_interpret_rejects_missing_model_without_request():
    client = OllamaClient("http://ollama:11434", "")

    with pytest.raises(OllamaConfigurationError):
        await client.interpret("consulta", date(2026, 12, 10))


@pytest.mark.asyncio
async def test_interpret_maps_connection_failure():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("not reachable", request=request)

    client = OllamaClient(
        "http://ollama:11434",
        "llama3.2:latest",
        transport=httpx.MockTransport(handler),
    )

    with pytest.raises(OllamaUnavailable):
        await client.interpret("consulta", date(2026, 12, 10))


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "content",
    ["not-json", _intent_json(extra="unsupported")],
)
async def test_interpret_rejects_invalid_model_output(content):
    client = OllamaClient(
        "http://ollama:11434",
        "llama3.2:latest",
        transport=httpx.MockTransport(
            lambda request: httpx.Response(200, json={"message": {"content": content}})
        ),
    )

    with pytest.raises(OllamaInvalidResponse):
        await client.interpret("consulta", date(2026, 12, 10))


@pytest.mark.asyncio
async def test_interpret_rejects_reversed_date_range():
    client = OllamaClient(
        "http://ollama:11434",
        "llama3.2:latest",
        transport=httpx.MockTransport(
            lambda request: httpx.Response(
                200,
                json={
                    "message": {
                        "content": _intent_json(
                            fecha_desde="2026-12-20", fecha_hasta="2026-12-10"
                        )
                    }
                },
            )
        ),
    )

    with pytest.raises(OllamaInvalidResponse):
        await client.interpret("consulta", date(2026, 12, 10))
