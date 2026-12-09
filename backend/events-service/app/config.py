from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://events:events@localhost:5432/events_db"
    reserva_ttl_minutes: int = 10
    redis_url: str | None = None
    catalogo_cache_ttl_seconds: int = 60
    redis_socket_timeout_seconds: float = 0.3

    model_config = {"env_file": ".env"}


settings = Settings()
