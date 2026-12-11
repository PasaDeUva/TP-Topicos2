from app.config import Settings


def test_ollama_settings_default_to_host_service(monkeypatch):
    monkeypatch.delenv("OLLAMA_BASE_URL", raising=False)
    monkeypatch.delenv("OLLAMA_MODEL", raising=False)
    monkeypatch.delenv("OLLAMA_TIMEOUT_SECONDS", raising=False)
    monkeypatch.delenv("ASSISTANT_REDIS_URL", raising=False)
    monkeypatch.delenv("ASSISTANT_CONVERSATION_TTL_SECONDS", raising=False)
    monkeypatch.delenv("ASSISTANT_GUEST_DAILY_LIMIT", raising=False)
    monkeypatch.delenv("ASSISTANT_ACCOUNT_DAILY_LIMIT", raising=False)
    monkeypatch.delenv("ASSISTANT_BURST_LIMIT", raising=False)
    monkeypatch.delenv("ASSISTANT_BURST_WINDOW_SECONDS", raising=False)

    settings = Settings(_env_file=None)

    assert settings.ollama_base_url == "http://host.docker.internal:11434"
    assert settings.ollama_model == "qwen2.5:3b"
    assert settings.ollama_timeout_seconds == 60
    assert settings.assistant_redis_url == "redis://redis:6379/0"
    assert settings.assistant_conversation_ttl_seconds == 21600
    assert settings.assistant_guest_daily_limit == 3
    assert settings.assistant_account_daily_limit == 30
    assert settings.assistant_burst_limit == 10
    assert settings.assistant_burst_window_seconds == 60


def test_ollama_settings_allow_selecting_host_and_model(monkeypatch):
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://host.docker.internal:11434")
    monkeypatch.setenv("OLLAMA_MODEL", "glm-local:latest")
    monkeypatch.setenv("OLLAMA_TIMEOUT_SECONDS", "45")

    settings = Settings(_env_file=None)

    assert settings.ollama_base_url == "http://host.docker.internal:11434"
    assert settings.ollama_model == "glm-local:latest"
    assert settings.ollama_timeout_seconds == 45


def test_assistant_burst_limit_is_configurable(monkeypatch):
    monkeypatch.setenv("ASSISTANT_BURST_LIMIT", "8")
    monkeypatch.setenv("ASSISTANT_BURST_WINDOW_SECONDS", "45")

    settings = Settings(_env_file=None)

    assert settings.assistant_burst_limit == 8
    assert settings.assistant_burst_window_seconds == 45
