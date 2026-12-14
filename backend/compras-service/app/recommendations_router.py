import uuid
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.events_client import EventsClient, EventsServiceError, get_events_client
from app.identity import current_customer
from app.models import PreferenciaCliente
from app.recommendations import build_recommendations

router = APIRouter(prefix="/compras", tags=["recomendaciones"])


class PreferenciasIn(BaseModel):
    texto: str | None = Field(default=None, max_length=200)
    lugar: str | None = Field(default=None, max_length=120)
    fecha_desde: date | None = None
    fecha_hasta: date | None = None
    tipo_modalidad: Literal["general", "numerado"] | None = None

    @field_validator("texto", "lugar", mode="before")
    @classmethod
    def normalize_optional_str(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, str):
            trimmed = value.strip()
            return trimmed or None
        return value

    @field_validator("tipo_modalidad", mode="before")
    @classmethod
    def normalize_optional_modality(cls, value: object) -> object:
        if value == "":
            return None
        return value

    @model_validator(mode="after")
    def validate_date_range(self) -> "PreferenciasIn":
        if (
            self.fecha_desde is not None
            and self.fecha_hasta is not None
            and self.fecha_desde > self.fecha_hasta
        ):
            raise ValueError("fecha_desde must be <= fecha_hasta")
        return self


class PreferenciasOut(BaseModel):
    texto: str | None = None
    lugar: str | None = None
    fecha_desde: date | None = None
    fecha_hasta: date | None = None
    tipo_modalidad: Literal["general", "numerado"] | None = None
    actualizado_en: datetime | None = None

    model_config = {"from_attributes": True}


class RecomendacionEventoOut(BaseModel):
    id: str
    nombre: str
    descripcion: str | None = None
    fecha: str
    ciudad: str | None = None
    provincia: str | None = None
    venue: str
    imagen_url: str | None = None
    modalidades: list[dict]
    score: int


class RecomendacionesOut(BaseModel):
    criterio: Literal["preferencias", "historial", "proximos"]
    eventos: list[RecomendacionEventoOut]


@router.get("/preferencias", response_model=PreferenciasOut)
async def obtener_preferencias(
    customer: uuid.UUID = Depends(current_customer),
    session: AsyncSession = Depends(get_session),
):
    pref = await session.get(PreferenciaCliente, customer)
    if pref is None:
        return PreferenciasOut()
    return pref


@router.put("/preferencias", response_model=PreferenciasOut)
async def guardar_preferencias(
    payload: PreferenciasIn,
    customer: uuid.UUID = Depends(current_customer),
    session: AsyncSession = Depends(get_session),
):
    pref = await session.get(PreferenciaCliente, customer)
    if pref is None:
        pref = PreferenciaCliente(
            cliente_id=customer,
            texto=payload.texto,
            lugar=payload.lugar,
            fecha_desde=payload.fecha_desde,
            fecha_hasta=payload.fecha_hasta,
            tipo_modalidad=payload.tipo_modalidad,
        )
        session.add(pref)
    else:
        pref.texto = payload.texto
        pref.lugar = payload.lugar
        pref.fecha_desde = payload.fecha_desde
        pref.fecha_hasta = payload.fecha_hasta
        pref.tipo_modalidad = payload.tipo_modalidad

    await session.commit()
    await session.refresh(pref)
    return pref


@router.delete("/preferencias", status_code=204)
async def eliminar_preferencias(
    customer: uuid.UUID = Depends(current_customer),
    session: AsyncSession = Depends(get_session),
):
    pref = await session.get(PreferenciaCliente, customer)
    if pref is not None:
        await session.delete(pref)
        await session.commit()
    return Response(status_code=204)


@router.get("/recomendaciones", response_model=RecomendacionesOut)
async def obtener_recomendaciones(
    request: Request,
    customer: uuid.UUID = Depends(current_customer),
    session: AsyncSession = Depends(get_session),
    events_client: EventsClient = Depends(get_events_client),
):
    try:
        criterio, eventos = await build_recommendations(
            session=session,
            events_client=events_client,
            customer_id=customer,
            correlation_id=request.state.correlation_id,
        )
    except EventsServiceError:
        raise HTTPException(status_code=503, detail="events service unavailable")

    return RecomendacionesOut(criterio=criterio, eventos=eventos)
