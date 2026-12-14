import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, Index, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.sql import func


class Base(DeclarativeBase):
    pass


class Compra(Base):
    __tablename__ = "compras"
    __table_args__ = (
        UniqueConstraint(
            "cliente_id", "idempotency_key", name="uq_compras_cliente_idempotency"
        ),
        Index("ix_compras_cliente_creado", "cliente_id", text("creado_en DESC")),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    cliente_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    evento_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    modalidad_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    reserva_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), nullable=False, index=True
    )
    asiento_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    estado: Mapped[str] = mapped_column(
        String(32), nullable=False, default="confirmada", server_default="confirmada"
    )
    idempotency_key: Mapped[str] = mapped_column(String(255), nullable=False)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )


class PreferenciaCliente(Base):
    __tablename__ = "preferencias_cliente"

    cliente_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True
    )
    texto: Mapped[str | None] = mapped_column(String(200), nullable=True)
    lugar: Mapped[str | None] = mapped_column(String(120), nullable=True)
    fecha_desde: Mapped[date | None] = mapped_column(Date, nullable=True)
    fecha_hasta: Mapped[date | None] = mapped_column(Date, nullable=True)
    tipo_modalidad: Mapped[str | None] = mapped_column(String(32), nullable=True)
    actualizado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
