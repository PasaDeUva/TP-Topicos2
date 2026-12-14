"""Contract for authenticated recommendations consumed by the assistant."""

from datetime import date
from typing import Any, Literal, Protocol
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.events_client import EventsClient, EventsServiceError
from app.identity import authorized_customer
from app.recommendations import build_recommendations


class RecommendationResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    criterio: Literal["preferencias", "historial", "proximos"]
    eventos: list[dict[str, Any]]


class RecommendationAccessDenied(Exception):
    """The authenticated account cannot access personalized recommendations."""


class RecommendationProviderUnavailable(Exception):
    """The recommendations use case is not available to the assistant."""


class RecommendationProvider(Protocol):
    async def recommend(
        self, account_id: UUID, today: date, correlation_id: str
    ) -> RecommendationResult: ...


class ComprasRecommendationProvider:
    def __init__(self, session: AsyncSession, events: EventsClient, token: str | None):
        self._session = session
        self._events = events
        self._token = token

    async def recommend(
        self, account_id: UUID, today: date, correlation_id: str
    ) -> RecommendationResult:
        if self._token is None:
            raise RecommendationAccessDenied
        try:
            customer = await authorized_customer(self._token)
        except HTTPException as exc:
            if exc.status_code == 403:
                raise RecommendationAccessDenied from exc
            if exc.status_code == 503:
                raise RecommendationProviderUnavailable from exc
            raise
        if customer != account_id:
            raise RecommendationAccessDenied
        try:
            criterio, eventos = await build_recommendations(
                self._session, self._events, customer, correlation_id
            )
        except (EventsServiceError, SQLAlchemyError) as exc:
            raise RecommendationProviderUnavailable from exc
        return RecommendationResult(criterio=criterio, eventos=eventos)
