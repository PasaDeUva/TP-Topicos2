"""Contract for authenticated recommendations consumed by the assistant."""

from datetime import date
from typing import Any, Literal, Protocol
from uuid import UUID

from pydantic import BaseModel, ConfigDict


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
