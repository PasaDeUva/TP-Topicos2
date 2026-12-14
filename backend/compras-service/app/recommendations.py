import asyncio
import unicodedata
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.events_client import EventsClient
from app.models import Compra, PreferenciaCliente

ARGENTINA_TZ = timezone(timedelta(hours=-3))
MAX_AVAILABILITY_CONCURRENCY = 8


def normalize_text(value: str | None) -> str:
    """Normaliza texto quitando tildes/diacríticos, espacios extremos y mayúsculas."""
    if not value:
        return ""
    decomposed = unicodedata.normalize("NFKD", value)
    without_marks = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return " ".join(without_marks.lower().split())


def _parse_event_datetime(raw_fecha: str | None) -> datetime | None:
    if not raw_fecha:
        return None
    try:
        parsed = datetime.fromisoformat(raw_fecha.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def has_active_preferences(pref: PreferenciaCliente | None) -> bool:
    if pref is None:
        return False
    return any(
        [
            bool(normalize_text(pref.texto)),
            bool(normalize_text(pref.lugar)),
            pref.fecha_desde is not None,
            pref.fecha_hasta is not None,
            bool(pref.tipo_modalidad),
        ]
    )


def score_event_by_preferences(
    event: dict,
    event_dt_utc: datetime,
    pref: PreferenciaCliente,
) -> int:
    """Asigna 1 punto por cada criterio coincidente sin excluir parciales."""
    score = 0

    texto_q = normalize_text(pref.texto)
    if texto_q:
        nombre = normalize_text(event.get("nombre"))
        descripcion = normalize_text(event.get("descripcion"))
        if texto_q in nombre or texto_q in descripcion:
            score += 1

    lugar_q = normalize_text(pref.lugar)
    if lugar_q:
        ciudad = normalize_text(event.get("ciudad"))
        provincia = normalize_text(event.get("provincia"))
        venue = normalize_text(event.get("venue"))
        if lugar_q in ciudad or lugar_q in provincia or lugar_q in venue:
            score += 1

    if pref.fecha_desde is not None or pref.fecha_hasta is not None:
        event_date = event_dt_utc.astimezone(ARGENTINA_TZ).date()
        after_start = pref.fecha_desde is None or event_date >= pref.fecha_desde
        before_end = pref.fecha_hasta is None or event_date <= pref.fecha_hasta
        if after_start and before_end:
            score += 1

    if pref.tipo_modalidad:
        modalidades = event.get("modalidades") or []
        if any(mod.get("tipo") == pref.tipo_modalidad for mod in modalidades):
            score += 1

    return score


def score_event_by_history(
    event: dict,
    purchased_cities: set[str],
    purchased_modality_types: set[str],
) -> int:
    """Asigna 1 punto por ciudad comprada y 1 punto por tipo de modalidad comprada."""
    score = 0
    ciudad = normalize_text(event.get("ciudad"))
    if ciudad and ciudad in purchased_cities:
        score += 1

    modalidades = event.get("modalidades") or []
    if any(mod.get("tipo") in purchased_modality_types for mod in modalidades):
        score += 1

    return score


async def _fetch_all_upcoming_catalog(
    events_client: EventsClient,
    correlation_id: str,
    today_ar: date,
) -> list[dict]:
    eventos: list[dict] = []
    pagina = 1
    while True:
        page_data = await events_client.listar_catalogo(
            {
                "pagina": str(pagina),
                "tamano": "100",
                "fecha_desde": today_ar.isoformat(),
            },
            correlation_id,
        )
        eventos.extend(page_data.get("eventos", []))
        total_paginas = int(page_data.get("total_paginas") or 0)
        if pagina >= total_paginas or total_paginas == 0:
            break
        pagina += 1
    return eventos


async def _filter_available_events(
    events: list[dict],
    events_client: EventsClient,
    correlation_id: str,
    now_utc: datetime,
) -> list[tuple[dict, datetime]]:
    candidates: list[tuple[dict, datetime]] = []
    for event in events:
        event_dt = _parse_event_datetime(event.get("fecha"))
        modalidades = event.get("modalidades") or []
        if event_dt is None or event_dt <= now_utc or not modalidades:
            continue
        candidates.append((event, event_dt))

    if not candidates:
        return []

    semaphore = asyncio.Semaphore(MAX_AVAILABILITY_CONCURRENCY)

    async def check_event_available(event: dict) -> bool:
        event_id = event.get("id")
        modalidades = event.get("modalidades") or []
        for mod in modalidades:
            mod_id = mod.get("id")
            if not event_id or not mod_id:
                continue
            async with semaphore:
                disponibles = await events_client.obtener_disponibilidad(
                    event_id, mod_id, correlation_id
                )
            if disponibles > 0:
                return True
        return False

    results = await asyncio.gather(
        *(check_event_available(event) for event, _ in candidates)
    )
    return [
        pair for pair, is_available in zip(candidates, results) if is_available
    ]


async def _extract_history_signals(
    session: AsyncSession,
    events_client: EventsClient,
    customer_id: uuid.UUID,
    correlation_id: str,
) -> tuple[set[str], set[str]]:
    rows = (
        await session.execute(
            select(Compra.evento_id, Compra.modalidad_id).where(
                Compra.cliente_id == customer_id
            )
        )
    ).all()
    if not rows:
        return set(), set()

    unique_event_ids = list({row.evento_id for row in rows})
    purchased_cities: set[str] = set()
    purchased_modality_types: set[str] = set()

    semaphore = asyncio.Semaphore(MAX_AVAILABILITY_CONCURRENCY)

    async def fetch_event(evento_id: uuid.UUID) -> tuple[uuid.UUID, dict | None]:
        async with semaphore:
            return evento_id, await events_client.obtener_evento(
                evento_id, correlation_id
            )

    events_by_id = dict(
        await asyncio.gather(
            *(fetch_event(evento_id) for evento_id in unique_event_ids)
        )
    )

    for row in rows:
        evento = events_by_id.get(row.evento_id)
        if not evento:
            continue
        ciudad = normalize_text(evento.get("ciudad"))
        if ciudad:
            purchased_cities.add(ciudad)
        for mod in evento.get("modalidades") or []:
            if str(mod.get("id")) == str(row.modalidad_id) and mod.get("tipo"):
                purchased_modality_types.add(str(mod["tipo"]))

    return purchased_cities, purchased_modality_types


async def build_recommendations(
    session: AsyncSession,
    events_client: EventsClient,
    customer_id: uuid.UUID,
    correlation_id: str,
    now_utc: datetime | None = None,
) -> tuple[Literal["preferencias", "historial", "proximos"], list[dict]]:
    """Genera recomendaciones ordenadas según preferencias, historial o próximos."""
    current_utc = now_utc or datetime.now(timezone.utc)
    today_ar = current_utc.astimezone(ARGENTINA_TZ).date()

    pref = await session.get(PreferenciaCliente, customer_id)
    catalog_events = await _fetch_all_upcoming_catalog(
        events_client, correlation_id, today_ar
    )
    eligible = await _filter_available_events(
        catalog_events, events_client, correlation_id, current_utc
    )

    if has_active_preferences(pref):
        assert pref is not None
        scored = [
            (
                score_event_by_preferences(event, event_dt, pref),
                event_dt,
                str(event.get("id", "")),
                event,
            )
            for event, event_dt in eligible
        ]
        scored.sort(key=lambda item: (-item[0], item[1], item[2]))
        return (
            "preferencias",
            [{**event, "score": score} for score, _, _, event in scored],
        )

    purchased_cities, purchased_modality_types = await _extract_history_signals(
        session, events_client, customer_id, correlation_id
    )
    if purchased_cities or purchased_modality_types:
        scored = [
            (
                score_event_by_history(
                    event, purchased_cities, purchased_modality_types
                ),
                event_dt,
                str(event.get("id", "")),
                event,
            )
            for event, event_dt in eligible
        ]
        scored.sort(key=lambda item: (-item[0], item[1], item[2]))
        return (
            "historial",
            [{**event, "score": score} for score, _, _, event in scored],
        )

    ordered = sorted(
        eligible,
        key=lambda item: (item[1], str(item[0].get("id", ""))),
    )
    return (
        "proximos",
        [{**event, "score": 0} for event, _ in ordered],
    )
