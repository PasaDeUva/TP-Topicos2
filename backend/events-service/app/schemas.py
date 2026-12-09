import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator, model_validator


def _strip_non_empty(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("field must not be empty")
    return cleaned


def _validate_imagen_url(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = _strip_non_empty(value)
    if len(cleaned) > 500:
        raise ValueError("imagen_url exceeds 500 characters")
    parsed = urlparse(cleaned)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise ValueError("imagen_url must use http or https scheme")
    return cleaned


class AsientoIn(BaseModel):
    fila: str = Field(min_length=1, max_length=10)
    numero: int = Field(ge=1)


class AsientoOut(BaseModel):
    id: uuid.UUID
    fila: str
    numero: int
    estado: str

    model_config = {"from_attributes": True}


class SectorIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=100)
    precio: Decimal = Field(ge=0)
    asientos: list[AsientoIn] = Field(min_length=1)

    @field_validator("asientos")
    @classmethod
    def validate_no_duplicate_asientos(cls, v: list[AsientoIn]) -> list[AsientoIn]:
        seen = set()
        for a in v:
            key = (a.fila, a.numero)
            if key in seen:
                raise ValueError(
                    f"asiento duplicado en sector: fila={a.fila}, numero={a.numero}"
                )
            seen.add(key)
        return v


class SectorOut(BaseModel):
    id: uuid.UUID
    nombre: str
    precio: Decimal
    asientos: list[AsientoOut] = []

    model_config = {"from_attributes": True}


class ModalidadIn(BaseModel):
    id: uuid.UUID | None = None
    nombre: str = Field(min_length=1, max_length=100)
    tipo: Literal["numerado", "general"]
    precio: Decimal | None = None
    cupo: int | None = None
    sectores: list[SectorIn] = []

    @model_validator(mode="after")
    def validate_tipo_fields(self) -> "ModalidadIn":
        if self.tipo == "general":
            if self.precio is None or self.precio < 0:
                raise ValueError("precio es obligatorio y >= 0 en modalidad general")
            if self.cupo is None or self.cupo < 0:
                raise ValueError("cupo es obligatorio y >= 0 en modalidad general")
            if self.sectores:
                raise ValueError("modalidad general no admite sectores")
        elif self.tipo == "numerado":
            if self.precio is not None or self.cupo is not None:
                raise ValueError("modalidad numerada no admite precio ni cupo directo")
            if not self.sectores:
                raise ValueError("modalidad numerada requiere al menos un sector")
        return self


class ModalidadOut(BaseModel):
    id: uuid.UUID
    nombre: str
    tipo: str
    precio: Decimal | None = None
    cupo: int | None = None
    sectores: list[SectorOut] = []

    model_config = {"from_attributes": True}


class _EventoBaseIn(BaseModel):
    owner_id: uuid.UUID | None = None
    nombre: str = Field(min_length=1, max_length=255)
    descripcion: str | None = None
    venue: str = Field(min_length=1, max_length=255)
    imagen_url: str | None = Field(default=None, max_length=500)
    fecha: datetime
    modalidades: list[ModalidadIn] = Field(min_length=1)

    @field_validator("nombre", "venue")
    @classmethod
    def validate_required_text(cls, v: str) -> str:
        return _strip_non_empty(v)

    @field_validator("imagen_url")
    @classmethod
    def validate_imagen_url(cls, v: str | None) -> str | None:
        return _validate_imagen_url(v)

    @field_validator("fecha")
    @classmethod
    def validate_fecha_timezone(cls, v: datetime) -> datetime:
        if v.tzinfo is None or v.tzinfo.utcoffset(v) is None:
            raise ValueError("fecha must include timezone offset")
        return v


class EventoIn(_EventoBaseIn):
    ciudad: str = Field(min_length=1, max_length=120)
    provincia: str = Field(min_length=1, max_length=120)

    @field_validator("ciudad", "provincia")
    @classmethod
    def validate_ubicacion_requerida(cls, v: str) -> str:
        return _strip_non_empty(v)


class EventoUpdateIn(_EventoBaseIn):
    ciudad: str | None = Field(default=None, max_length=120)
    provincia: str | None = Field(default=None, max_length=120)

    @field_validator("ciudad", "provincia")
    @classmethod
    def validate_ubicacion_opcional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _strip_non_empty(v)

    @model_validator(mode="after")
    def validate_ubicacion_pareada(self) -> "EventoUpdateIn":
        if (self.ciudad is None) != (self.provincia is None):
            raise ValueError("ciudad y provincia deben informarse juntas")
        return self


class EventoOut(BaseModel):
    id: uuid.UUID
    owner_id: uuid.UUID
    nombre: str
    descripcion: str | None
    venue: str
    ciudad: str | None
    provincia: str | None
    imagen_url: str | None
    fecha: datetime
    activo: bool
    creado_en: datetime
    modalidades: list[ModalidadOut]

    model_config = {"from_attributes": True}


class CatalogoModalidadOut(BaseModel):
    id: uuid.UUID
    nombre: str
    tipo: str

    model_config = {"from_attributes": True}


class CatalogoEventoOut(BaseModel):
    id: uuid.UUID
    nombre: str
    descripcion: str | None
    fecha: datetime
    ciudad: str | None
    provincia: str | None
    venue: str
    imagen_url: str | None
    modalidades: list[CatalogoModalidadOut]

    model_config = {"from_attributes": True}


class CatalogoPaginaOut(BaseModel):
    eventos: list[CatalogoEventoOut]
    pagina: int
    total_paginas: int


class DisponibilidadOut(BaseModel):
    disponibles: int


class ReservaIn(BaseModel):
    asiento_id: uuid.UUID | None = None


class ReservaOut(BaseModel):
    reserva_id: uuid.UUID


class ConfirmacionOut(BaseModel):
    status: str


class LiberacionOut(BaseModel):
    status: str
