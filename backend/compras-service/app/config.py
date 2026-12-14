from pydantic import Field
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://compras:compras@localhost:5432/compras_db"
    events_service_url: str = "http://localhost:8001"
    events_timeout_seconds: float = 0.8
    events_service_id: str = "purchases"
    events_reservations_service_token: str = ""
    ollama_base_url: str = "http://host.docker.internal:11434"
    ollama_model: str = "qwen2.5:3b"
    ollama_timeout_seconds: float = 60.0
    assistant_redis_url: str = "redis://redis:6379/0"
    assistant_conversation_ttl_seconds: int = 21600
    assistant_guest_daily_limit: int = 3
    assistant_account_daily_limit: int = 30
    assistant_burst_limit: int = Field(default=10, gt=0)
    assistant_burst_window_seconds: int = Field(default=60, gt=0)

    model_config = {"env_file": ".env"}


settings = Settings()
