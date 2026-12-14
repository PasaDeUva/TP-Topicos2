from app.rate_limit import SlidingWindowRateLimiter
from tests.test_registration import client  # noqa: F401


def test_sliding_window_rate_limiter_resets_after_window():
    limiter = SlidingWindowRateLimiter()
    keys = ("login:ip:127.0.0.1",)
    assert limiter.check_and_record(keys, max_attempts=2, window_seconds=10, now=100.0) is None
    assert limiter.check_and_record(keys, max_attempts=2, window_seconds=10, now=102.0) is None

    retry_after = limiter.check_and_record(keys, max_attempts=2, window_seconds=10, now=103.0)
    assert retry_after == 7

    # Once the oldest timestamp (100.0) expires past 110.0, a new request is allowed
    assert limiter.check_and_record(keys, max_attempts=2, window_seconds=10, now=110.1) is None


def test_register_rate_limit_returns_429_and_retry_after(client, monkeypatch):  # noqa: F811
    monkeypatch.setenv("AUTH_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("AUTH_RATE_LIMIT_MAX_ATTEMPTS", "2")
    monkeypatch.setenv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60")

    for idx in range(2):
        res = client.post(
            "/auth/register",
            json={"email": f"rl-reg-{idx}@example.com", "password": "password123", "role": "cliente"},
        )
        assert res.status_code in (201, 409)

    blocked = client.post(
        "/auth/register",
        json={"email": "rl-reg-3@example.com", "password": "password123", "role": "cliente"},
    )
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "rate_limit_exceeded"
    assert int(blocked.headers["Retry-After"]) >= 1


def test_login_and_web_login_rate_limit_returns_429_and_retry_after(client, monkeypatch):  # noqa: F811
    monkeypatch.setenv("AUTH_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("AUTH_RATE_LIMIT_MAX_ATTEMPTS", "2")
    monkeypatch.setenv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60")
    monkeypatch.setenv("IDENTITY_ENV", "local")
    monkeypatch.setenv("IDENTITY_WEB_ALLOW_LOCAL_HTTP", "true")
    monkeypatch.setenv("IDENTITY_WEB_ORIGINS", "http://localhost:5174")
    monkeypatch.setenv("IDENTITY_WEB_CSRF_SECRET", "a" * 32)

    for _ in range(2):
        res = client.post(
            "/auth/login",
            json={"email": "noexiste@example.com", "password": "wrong-password"},
        )
        assert res.status_code == 401

    blocked_api = client.post(
        "/auth/login",
        json={"email": "noexiste@example.com", "password": "wrong-password"},
    )
    assert blocked_api.status_code == 429
    assert blocked_api.json()["code"] == "rate_limit_exceeded"
    assert int(blocked_api.headers["Retry-After"]) >= 1

    for _ in range(2):
        res = client.post(
            "/auth/web/login",
            headers={"Origin": "http://localhost:5174"},
            json={"email": "noexiste-web@example.com", "password": "wrong-password"},
        )
        assert res.status_code == 401

    blocked_web = client.post(
        "/auth/web/login",
        headers={"Origin": "http://localhost:5174"},
        json={"email": "noexiste-web@example.com", "password": "wrong-password"},
    )
    assert blocked_web.status_code == 429
    assert blocked_web.json()["code"] == "rate_limit_exceeded"
    assert blocked_web.headers.get("Cache-Control") == "no-store"
    assert int(blocked_web.headers["Retry-After"]) >= 1
