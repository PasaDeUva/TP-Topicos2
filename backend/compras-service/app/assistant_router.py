"""HTTP routes for the conversational event assistant."""

import unicodedata
import uuid
from datetime import date, datetime, time, timedelta
from functools import lru_cache
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.assistant_recommendations import (
    ComprasRecommendationProvider,
    RecommendationAccessDenied,
    RecommendationProvider,
    RecommendationProviderUnavailable,
    RecommendationResult,
)
from app.assistant_store import (
    AssistantQuotaExceeded,
    AssistantRateLimitExceeded,
    AssistantStore,
    AssistantStoreUnavailable,
    QuotaReservation,
)
from app.config import settings
from app.database import get_session
from app.events_client import (
    EventsCatalogQueryError,
    EventsClient,
    EventsServiceError,
    get_events_client,
)
from app.identity import authorized_account, authorized_admin
from app.ollama_client import (
    AssistantIntent,
    OllamaClient,
    OllamaConfigurationError,
    OllamaInvalidResponse,
    OllamaUnavailable,
)

router = APIRouter(prefix="/asistente", tags=["asistente"])
ARGENTINA = ZoneInfo("America/Argentina/Buenos_Aires")
DEVICE_COOKIE = "ticket_plus_assistant_device"
DEVICE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60
CATALOG_PAGE_SIZE = 100
MAX_ASSISTANT_RESULTS = 20
bearer = HTTPBearer(auto_error=False)


class AssistantMessageIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mensaje: str | None = Field(default=None, min_length=1, max_length=2000)
    conversacion_id: uuid.UUID | None = None
    opcion: str | None = Field(default=None, min_length=1, max_length=80)

    @model_validator(mode="after")
    def validate_message_shape(self) -> "AssistantMessageIn":
        is_initial = (
            self.mensaje is not None
            and self.conversacion_id is None
            and self.opcion is None
        )
        is_reply = self.conversacion_id is not None and (
            (self.mensaje is not None and self.opcion is None)
            or (self.mensaje is None and self.opcion is not None)
        )
        if not (is_initial or is_reply):
            raise ValueError(
                "send mensaje, or conversacion_id with exactly one of mensaje or opcion"
            )
        return self


class AssistantOption(BaseModel):
    id: str
    texto: str


class AssistantResponse(BaseModel):
    estado: Literal[
        "resultados",
        "aclaracion",
        "sin_resultados",
        "cuota_agotada",
        "limite_frecuencia",
        "no_disponible",
    ]
    mensaje: str
    opciones: list[AssistantOption] = Field(default_factory=list)
    eventos: list[dict] = Field(default_factory=list)
    conversacion_id: uuid.UUID | None = None
    reinicia_en: datetime | None = None


class AssistantModelsResponse(BaseModel):
    modelos: list[str]
    modelo_predeterminado: str
    modelo_seleccionado: str | None


class AssistantModelPreferenceIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    modelo: str | None = Field(min_length=1, max_length=200)


@lru_cache(maxsize=1)
def get_assistant_store() -> AssistantStore:
    client = Redis.from_url(settings.assistant_redis_url, decode_responses=True)
    return AssistantStore(
        client,
        conversation_ttl_seconds=settings.assistant_conversation_ttl_seconds,
        guest_daily_limit=settings.assistant_guest_daily_limit,
        account_daily_limit=settings.assistant_account_daily_limit,
        burst_limit=settings.assistant_burst_limit,
        burst_window_seconds=settings.assistant_burst_window_seconds,
    )


def get_ollama_client() -> OllamaClient:
    return OllamaClient(
        settings.ollama_base_url,
        settings.ollama_model,
        settings.ollama_timeout_seconds,
    )


def get_recommendation_provider(
    session: AsyncSession = Depends(get_session),
    events: EventsClient = Depends(get_events_client),
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> RecommendationProvider:
    return ComprasRecommendationProvider(
        session, events, credentials.credentials if credentials else None
    )


async def _current_account(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> uuid.UUID | None:
    if credentials is None:
        return None
    return await authorized_account(credentials.credentials)


async def _current_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> uuid.UUID:
    if credentials is None:
        raise HTTPException(status_code=401, detail="authentication required")
    return await authorized_admin(credentials.credentials)


@router.get("/modelos", response_model=AssistantModelsResponse)
async def list_assistant_models(
    admin_id: uuid.UUID = Depends(_current_admin),
    ollama: OllamaClient = Depends(get_ollama_client),
    store: AssistantStore = Depends(get_assistant_store),
) -> AssistantModelsResponse:
    try:
        models = await ollama.list_models()
        selected_model = await store.get_model_preference()
    except (
        AssistantStoreUnavailable,
        OllamaConfigurationError,
        OllamaInvalidResponse,
        OllamaUnavailable,
    ):
        raise HTTPException(status_code=503, detail="model list unavailable") from None
    if selected_model is not None and selected_model not in models:
        try:
            cleared = await store.clear_model_if_unchanged(selected_model)
            selected_model = None if cleared else await store.get_model_preference()
        except AssistantStoreUnavailable:
            raise HTTPException(
                status_code=503, detail="model preference unavailable"
            ) from None
    return AssistantModelsResponse(
        modelos=models,
        modelo_predeterminado=settings.ollama_model,
        modelo_seleccionado=selected_model,
    )


@router.put("/modelo", response_model=AssistantModelsResponse)
async def set_assistant_model(
    payload: AssistantModelPreferenceIn,
    admin_id: uuid.UUID = Depends(_current_admin),
    store: AssistantStore = Depends(get_assistant_store),
    ollama: OllamaClient = Depends(get_ollama_client),
) -> AssistantModelsResponse:
    try:
        models = await ollama.list_models()
    except (OllamaConfigurationError, OllamaInvalidResponse, OllamaUnavailable):
        raise HTTPException(status_code=503, detail="model list unavailable") from None
    if payload.modelo is not None and payload.modelo not in models:
        raise HTTPException(status_code=422, detail="model not installed")
    try:
        await store.set_model_preference(payload.modelo)
    except AssistantStoreUnavailable:
        raise HTTPException(
            status_code=503, detail="model preference unavailable"
        ) from None
    return AssistantModelsResponse(
        modelos=models,
        modelo_predeterminado=settings.ollama_model,
        modelo_seleccionado=payload.modelo,
    )


def _local_now() -> datetime:
    return datetime.now(ARGENTINA)


def _weekend_start(current_date: date) -> date:
    days_until_friday = (4 - current_date.weekday()) % 7
    if days_until_friday == 0:
        days_until_friday = 7
    return current_date + timedelta(days=days_until_friday)


def _date_filters(
    intent: AssistantIntent, today: date
) -> tuple[dict[str, str], tuple[date, date] | None]:
    if intent.periodo_relativo == "proximo_fin_de_semana":
        start = _weekend_start(today)
        return {}, (start, start + timedelta(days=2))

    if intent.fecha_desde is not None and intent.fecha_hasta is not None:
        return {}, (intent.fecha_desde, intent.fecha_hasta)
    if intent.fecha_desde is not None:
        return {}, (intent.fecha_desde, intent.fecha_desde)
    if intent.fecha_hasta is not None:
        return {}, (intent.fecha_hasta, intent.fecha_hasta)
    return {}, None


def _weekend_options(today: date) -> list[AssistantOption]:
    weekday = today.weekday()
    current_start = today - timedelta(days=weekday - 4)
    next_start = current_start + timedelta(days=7)
    current_end = current_start + timedelta(days=2)
    next_end = next_start + timedelta(days=2)
    return [
        AssistantOption(
            id="actual",
            texto=f"Este fin de semana ({current_start:%d/%m}–{current_end:%d/%m})",
        ),
        AssistantOption(
            id="siguiente",
            texto=f"El siguiente ({next_start:%d/%m}–{next_end:%d/%m})",
        ),
    ]


def _next_midnight(now: datetime) -> datetime:
    local_now = now.astimezone(ARGENTINA)
    tomorrow = local_now.date() + timedelta(days=1)
    return datetime.combine(tomorrow, time.min, tzinfo=ARGENTINA)


def _owner_id(account_id: uuid.UUID | None, device_id: str) -> str:
    return f"account:{account_id}" if account_id else f"guest:{device_id}"


def _card(event: dict) -> dict:
    card = {
        key: event[key]
        for key in (
            "id",
            "nombre",
            "descripcion",
            "fecha",
            "ciudad",
            "provincia",
            "lugar",
            "imagen_url",
            "modalidades",
        )
        if key in event
    }
    if "lugar" not in card and "venue" in event:
        card["lugar"] = event["venue"]
    return card


def _normalize_search_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value.casefold())
    return "".join(char for char in normalized if not unicodedata.combining(char))


def _catalog_city_filter(city: str) -> str:
    normalized = " ".join(city.split())
    words = normalized.split(" ")
    if len(words) > 1 and _normalize_search_text(words[-1]) == "capital":
        return " ".join(words[:-1])
    return normalized


def _matches_intent(event: dict, intent: AssistantIntent) -> bool:
    if intent.tipo_modalidad:
        modalities = event.get("modalidades")
        if not isinstance(modalities, list) or not any(
            isinstance(modality, dict) and modality.get("tipo") == intent.tipo_modalidad
            for modality in modalities
        ):
            return False

    if intent.texto:
        searchable_values = [
            event.get("nombre"),
            event.get("descripcion"),
            event.get("ciudad"),
            event.get("provincia"),
            event.get("lugar", event.get("venue")),
        ]
        modalities = event.get("modalidades")
        if isinstance(modalities, list):
            searchable_values.extend(
                value
                for modality in modalities
                if isinstance(modality, dict)
                for value in (modality.get("nombre"), modality.get("tipo"))
            )
        searchable_text = _normalize_search_text(
            " ".join(value for value in searchable_values if isinstance(value, str))
        )
        if _normalize_search_text(intent.texto) not in searchable_text:
            return False

    return True


async def _search_catalog(
    events: EventsClient,
    filters: dict[str, str],
    correlation_id: str,
    intent: AssistantIntent,
) -> list[dict]:
    matching_events: list[dict] = []
    page = 1
    total_pages = 1

    while page <= total_pages and len(matching_events) < MAX_ASSISTANT_RESULTS:
        response = await events.listar_catalogo(
            {
                **filters,
                "pagina": str(page),
                "tamano": str(CATALOG_PAGE_SIZE),
            },
            correlation_id,
        )
        page_events = response.get("eventos")
        response_total_pages = response.get("total_paginas", page)
        if (
            not isinstance(page_events, list)
            or not isinstance(response_total_pages, int)
            or response_total_pages < 0
            or (response_total_pages == 0 and (page != 1 or page_events))
            or (response_total_pages > 0 and response_total_pages < page)
        ):
            raise EventsServiceError("invalid catalog pagination")

        total_pages = response_total_pages
        matching_events.extend(
            event
            for event in page_events
            if isinstance(event, dict) and _matches_intent(event, intent)
        )
        page += 1

    return matching_events[:MAX_ASSISTANT_RESULTS]


def _response(
    estado: str,
    mensaje: str,
    *,
    opciones: list[AssistantOption] | None = None,
    eventos: list[dict] | None = None,
    conversacion_id: uuid.UUID | None = None,
    reinicia_en: datetime | None = None,
    status_code: int = 200,
) -> JSONResponse:
    body = AssistantResponse(
        estado=estado,
        mensaje=mensaje,
        opciones=opciones or [],
        eventos=eventos or [],
        conversacion_id=conversacion_id,
        reinicia_en=reinicia_en,
    ).model_dump(mode="json", exclude_none=True)
    return JSONResponse(status_code=status_code, content=body)


@router.post("/mensajes", response_model=AssistantResponse)
async def post_message(
    payload: AssistantMessageIn,
    request: Request,
    account_id: uuid.UUID | None = Depends(_current_account),
    store: AssistantStore = Depends(get_assistant_store),
    ollama: OllamaClient = Depends(get_ollama_client),
    events: EventsClient = Depends(get_events_client),
    recommendations: RecommendationProvider | None = Depends(
        get_recommendation_provider
    ),
):
    device_id = request.cookies.get(DEVICE_COOKIE)
    new_device = not device_id or len(device_id) > 128
    if new_device:
        device_id = uuid.uuid4().hex

    def respond(*args, **kwargs) -> JSONResponse:
        result = _response(*args, **kwargs)
        if new_device:
            result.set_cookie(
                DEVICE_COOKIE,
                device_id,
                max_age=DEVICE_COOKIE_MAX_AGE,
                httponly=True,
                secure=request.url.scheme == "https",
                samesite="lax",
                path="/",
            )
        return result

    owner_id = _owner_id(account_id, device_id)
    client_ip = request.client.host if request.client else "unknown"
    now = _local_now()
    intent: AssistantIntent
    try:
        await store.check_burst_limit(
            ip_address=client_ip,
            device_id=device_id,
            now=now,
        )
    except AssistantRateLimitExceeded:
        return respond(
            "limite_frecuencia",
            "Enviaste varias solicitudes seguidas. Esperá un minuto y probá de nuevo.",
            status_code=429,
        )
    except AssistantStoreUnavailable:
        return respond(
            "no_disponible",
            "El asistente no está disponible. Probá de nuevo.",
            status_code=503,
        )

    if payload.mensaje is not None:
        try:
            selected_model = await store.get_model_preference()
            if selected_model is not None:
                available_models = await ollama.list_models()
                if selected_model not in available_models:
                    return respond(
                        "no_disponible",
                        "El modelo configurado no está instalado. "
                        "Contactá al administrador.",
                        status_code=503,
                    )
                ollama = ollama.with_model(selected_model)
        except AssistantStoreUnavailable:
            return respond(
                "no_disponible",
                "No pude cargar la configuración del modelo. Probá de nuevo.",
                status_code=503,
            )
        except (OllamaConfigurationError, OllamaInvalidResponse, OllamaUnavailable):
            return respond(
                "no_disponible", "No se pudo consultar Ollama.", status_code=503
            )

    if payload.conversacion_id is None:
        assert payload.mensaje is not None
        try:
            intent = await ollama.interpret(payload.mensaje, now.date())
        except (OllamaConfigurationError, OllamaInvalidResponse, OllamaUnavailable):
            return respond(
                "no_disponible",
                "No pude interpretar la consulta. Probá de nuevo en unos minutos.",
                status_code=503,
            )

    else:
        conversation_id = payload.conversacion_id
        try:
            state = await store.get_conversation(str(conversation_id), owner_id)
        except AssistantStoreUnavailable:
            return respond(
                "no_disponible",
                "El asistente no está disponible. Probá de nuevo.",
                status_code=503,
            )
        if state is None:
            raise HTTPException(status_code=404, detail="conversation not found")
        intent = AssistantIntent.model_validate(
            {"tipo_consulta": "buscar", **state["intent"]}
        )
        if payload.opcion is not None:
            if state.get("pending") != "option":
                raise HTTPException(status_code=422, detail="unexpected option")
            if payload.opcion not in ("actual", "siguiente"):
                raise HTTPException(status_code=422, detail="invalid option")
            friday = date.fromisoformat(state["today"])
            if payload.opcion == "actual":
                start = friday - timedelta(days=friday.weekday() - 4)
            else:
                start = (
                    friday - timedelta(days=friday.weekday() - 4) + timedelta(days=7)
                )
            intent = intent.model_copy(
                update={
                    "fecha_desde": start,
                    "fecha_hasta": start + timedelta(days=2),
                    "periodo_relativo": None,
                }
            )
        else:
            if state.get("pending") != "location" or payload.mensaje is None:
                raise HTTPException(status_code=422, detail="unexpected message")
            try:
                location = await ollama.interpret(payload.mensaje, now.date())
            except (OllamaConfigurationError, OllamaInvalidResponse, OllamaUnavailable):
                return respond(
                    "no_disponible",
                    "No pude interpretar la aclaración. Probá de nuevo.",
                    status_code=503,
                )
            intent = intent.model_copy(
                update={
                    "ciudad": location.ciudad,
                    "provincia": location.provincia,
                }
            )

    is_recommendation = intent.tipo_consulta == "recomendar"
    if is_recommendation and account_id is None:
        return respond(
            "aclaracion",
            "Para recomendaciones personalizadas, iniciá sesión como cliente.",
        )
    if is_recommendation and recommendations is None:
        return respond(
            "no_disponible",
            (
                "Las recomendaciones personalizadas todavía no están disponibles. "
                "Probá de nuevo más tarde."
            ),
            status_code=503,
        )

    if (
        not is_recommendation
        and intent.periodo_relativo == "proximo_fin_de_semana"
        and now.weekday() >= 4
    ):
        conversation_id = uuid.uuid4()
        try:
            await store.save_conversation(
                str(conversation_id),
                owner_id,
                {
                    "intent": intent.model_dump(mode="json"),
                    "today": now.date().isoformat(),
                    "pending": "option",
                    "original_message": payload.mensaje,
                },
            )
        except AssistantStoreUnavailable:
            return respond(
                "no_disponible",
                "No pude guardar la aclaración. Probá de nuevo.",
                status_code=503,
            )
        return respond(
            "aclaracion",
            "¿Te referís a este fin de semana o al siguiente?",
            opciones=_weekend_options(now.date()),
            conversacion_id=conversation_id,
        )

    if not is_recommendation and intent.ciudad is None and intent.provincia is None:
        conversation_id = payload.conversacion_id or uuid.uuid4()
        if payload.conversacion_id is None:
            try:
                await store.save_conversation(
                    str(conversation_id),
                    owner_id,
                    {
                        "intent": intent.model_dump(mode="json"),
                        "today": now.date().isoformat(),
                        "pending": "location",
                        "original_message": payload.mensaje,
                    },
                )
            except AssistantStoreUnavailable:
                return respond(
                    "no_disponible",
                    "No pude guardar la aclaración. Probá de nuevo.",
                    status_code=503,
                )
        elif state.get("pending") == "option":
            updated_state = {
                **state,
                "intent": intent.model_dump(mode="json"),
                "pending": "location",
            }
            try:
                saved = await store.update_conversation(
                    str(conversation_id), owner_id, updated_state
                )
            except AssistantStoreUnavailable:
                return respond(
                    "no_disponible",
                    "No pude guardar la aclaración. Probá de nuevo.",
                    status_code=503,
                )
            if not saved:
                raise HTTPException(status_code=404, detail="conversation not found")
        return respond(
            "aclaracion",
            "¿En qué ciudad o provincia querés buscar eventos?",
            conversacion_id=conversation_id,
        )

    reservation: QuotaReservation | None = None
    recommendation_result: RecommendationResult | None = None
    try:
        reservation = await store.reserve_daily_quota(
            account_id=str(account_id) if account_id else None,
            ip_address=client_ip,
            device_id=device_id,
            now=now,
        )
        filters: dict[str, str] = {}
        if intent.ciudad:
            filters["ciudad"] = _catalog_city_filter(intent.ciudad)
        if intent.provincia:
            filters["provincia"] = intent.provincia
        _, date_range = _date_filters(intent, now.date())
        if date_range:
            filters["fecha_desde"] = date_range[0].isoformat()
            filters["fecha_hasta"] = date_range[1].isoformat()

        correlation_id = request.headers.get("X-Correlation-Id", str(uuid.uuid4()))
        if is_recommendation:
            assert account_id is not None and recommendations is not None
            recommendation_result = RecommendationResult.model_validate(
                await recommendations.recommend(account_id, now.date(), correlation_id)
            )
            catalog_events = recommendation_result.eventos
        else:
            catalog_events = await _search_catalog(
                events, filters, correlation_id, intent
            )
    except EventsCatalogQueryError:
        if reservation is not None:
            try:
                await store.release_reservation(reservation)
            except AssistantStoreUnavailable:
                pass
        return respond(
            "aclaracion",
            (
                "El catálogo admite búsquedas de hasta 365 días. Acotá el rango "
                "de fechas y volvé a consultar."
            ),
        )
    except RecommendationAccessDenied:
        if reservation is not None:
            try:
                await store.release_reservation(reservation)
            except AssistantStoreUnavailable:
                pass
        raise HTTPException(status_code=403, detail="client role required") from None
    except HTTPException:
        if reservation is not None:
            try:
                await store.release_reservation(reservation)
            except AssistantStoreUnavailable:
                pass
        raise
    except AssistantQuotaExceeded:
        return respond(
            "cuota_agotada",
            (
                "Alcanzaste el límite diario. Iniciá sesión para continuar."
                if account_id is None
                else "Alcanzaste el límite diario de tu cuenta. Probá de nuevo mañana."
            ),
            reinicia_en=_next_midnight(now),
            status_code=429,
        )
    except (
        AssistantStoreUnavailable,
        EventsServiceError,
        RecommendationProviderUnavailable,
        ValidationError,
    ):
        if reservation is not None:
            try:
                await store.release_reservation(reservation)
            except AssistantStoreUnavailable:
                pass
        return respond(
            "no_disponible",
            "El asistente no está disponible. Probá de nuevo.",
            status_code=503,
        )

    cards = [_card(event) for event in catalog_events]
    if not cards:
        return respond(
            "sin_resultados",
            (
                "No encontré recomendaciones para tu perfil. Probá más adelante."
                if is_recommendation
                else (
                    "No encontré eventos con esos criterios. "
                    "Probá con otra fecha o ciudad."
                )
            ),
        )
    recommendation_messages = {
        "preferencias": "Estas recomendaciones coinciden con tus preferencias.",
        "historial": "Estas recomendaciones se basan en tus compras anteriores.",
        "proximos": "Estos son los próximos eventos disponibles.",
    }
    return respond(
        "resultados",
        (
            recommendation_messages[recommendation_result.criterio]
            if recommendation_result is not None
            else (
                "Encontré estos eventos. Revisá el detalle para consultar "
                "disponibilidad."
            )
        ),
        eventos=cards,
    )
