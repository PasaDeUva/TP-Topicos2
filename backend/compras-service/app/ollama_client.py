"""HTTP adapter for structured intent extraction through a local Ollama server."""

from datetime import date
from typing import Literal

import httpx
from pydantic import BaseModel, ConfigDict, ValidationError, model_validator


class AssistantIntent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tipo_consulta: Literal["buscar", "recomendar"]
    texto: str | None
    ciudad: str | None
    provincia: str | None
    fecha_desde: date | None
    fecha_hasta: date | None
    periodo_relativo: Literal["proximo_fin_de_semana"] | None
    tipo_modalidad: Literal["general", "numerado"] | None

    @model_validator(mode="before")
    @classmethod
    def normalize_empty_filters(cls, value: object) -> object:
        if not isinstance(value, dict):
            return value
        optional_filters = (
            "texto",
            "ciudad",
            "provincia",
            "fecha_desde",
            "fecha_hasta",
            "periodo_relativo",
            "tipo_modalidad",
        )
        return {
            key: None if key in optional_filters and item == "" else item
            for key, item in value.items()
        }

    @model_validator(mode="after")
    def validate_date_range(self) -> "AssistantIntent":
        if (
            self.fecha_desde is not None
            and self.fecha_hasta is not None
            and self.fecha_desde > self.fecha_hasta
        ):
            raise ValueError("fecha_desde must not be after fecha_hasta")
        return self


class OllamaConfigurationError(Exception):
    """Required local Ollama settings are missing or invalid."""


class OllamaUnavailable(Exception):
    """The configured Ollama server could not complete a request."""


class OllamaInvalidResponse(Exception):
    """Ollama returned content that does not match the intent schema."""


class OllamaClient:
    def __init__(
        self,
        base_url: str,
        model: str,
        timeout_seconds: float = 60.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._model = model.strip()
        self._timeout_seconds = timeout_seconds
        self._transport = transport

    def with_model(self, model: str) -> "OllamaClient":
        return OllamaClient(
            self._base_url,
            model,
            self._timeout_seconds,
            transport=self._transport,
        )

    async def list_models(self) -> list[str]:
        if not self._base_url or self._timeout_seconds <= 0:
            raise OllamaConfigurationError("Ollama settings are unavailable")
        try:
            async with httpx.AsyncClient(
                base_url=self._base_url,
                timeout=self._timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.get("/api/tags")
                response.raise_for_status()
                payload = response.json()
        except httpx.HTTPError as exc:
            raise OllamaUnavailable("Ollama request failed") from exc
        except (ValueError, TypeError) as exc:
            raise OllamaInvalidResponse("Ollama response is malformed") from exc

        models = payload.get("models") if isinstance(payload, dict) else None
        if not isinstance(models, list):
            raise OllamaInvalidResponse("Ollama model list is malformed")
        names = {
            item["name"]
            for item in models
            if isinstance(item, dict)
            and isinstance(item.get("name"), str)
            and item["name"].strip()
        }
        return sorted(names)

    async def interpret(self, message: str, today: date) -> AssistantIntent:
        if not self._base_url or not self._model or self._timeout_seconds <= 0:
            raise OllamaConfigurationError("Ollama settings are unavailable")

        system_prompt = (
            "Clasifica tipo_consulta como buscar o recomendar. Usa recomendar "
            "solo cuando la persona solicite recomendaciones personalizadas. "
            "No accedas ni inventes preferencias o historial; solo clasifica la "
            "consulta. Extrae solo filtros que la persona pidió "
            "explícitamente. No inventes eventos ni respondas con resultados. "
            "Devuelve solo el objeto solicitado por el esquema JSON. Los campos "
            "opcionales sin información deben ser null, nunca cadenas vacías. "
            "Para fechas explícitas, devuelve exactamente las fechas del mensaje "
            "en formato YYYY-MM-DD; si se indicó un solo día, úsalo en ambos "
            "límites. periodo_relativo solo se usa si la persona menciona próximo "
            "fin de semana; no calcules fechas relativas. "
            "La fecha de referencia es "
            f"{today.isoformat()} en la zona horaria Argentina."
        )
        messages = [
            {"role": "system", "content": system_prompt},
            {
                "role": "user",
                "content": "Teatro en Rosario el 18 de enero de 2027.",
            },
            {
                "role": "assistant",
                "content": (
                    '{"tipo_consulta":"buscar","texto":"teatro",'
                    '"ciudad":"Rosario","provincia":null,'
                    '"fecha_desde":"2027-01-18","fecha_hasta":"2027-01-18",'
                    '"periodo_relativo":null,"tipo_modalidad":null}'
                ),
            },
            {
                "role": "user",
                "content": "Eventos el próximo fin de semana en Córdoba.",
            },
            {
                "role": "assistant",
                "content": (
                    '{"tipo_consulta":"buscar","texto":null,"ciudad":"Córdoba",'
                    '"provincia":null,"fecha_desde":null,"fecha_hasta":null,'
                    '"periodo_relativo":"proximo_fin_de_semana",'
                    '"tipo_modalidad":null}'
                ),
            },
            {
                "role": "user",
                "content": "Recomendame eventos según mis compras.",
            },
            {
                "role": "assistant",
                "content": (
                    '{"tipo_consulta":"recomendar","texto":null,"ciudad":null,'
                    '"provincia":null,"fecha_desde":null,"fecha_hasta":null,'
                    '"periodo_relativo":null,"tipo_modalidad":null}'
                ),
            },
            {"role": "user", "content": message},
        ]
        payload = {
            "model": self._model,
            "messages": messages,
            "stream": False,
            "format": AssistantIntent.model_json_schema(),
            "options": {"temperature": 0},
        }

        try:
            async with httpx.AsyncClient(
                base_url=self._base_url,
                timeout=self._timeout_seconds,
                transport=self._transport,
            ) as client:
                response = await client.post("/api/chat", json=payload)
                response.raise_for_status()
                raw_content = response.json()["message"]["content"]
        except httpx.HTTPError as exc:
            raise OllamaUnavailable("Ollama request failed") from exc
        except (ValueError, KeyError, TypeError) as exc:
            raise OllamaInvalidResponse("Ollama response is malformed") from exc

        try:
            return AssistantIntent.model_validate_json(raw_content)
        except (ValidationError, TypeError) as exc:
            raise OllamaInvalidResponse(
                "Ollama response does not match the schema"
            ) from exc
