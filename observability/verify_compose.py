"""Verify the observability stack in a disposable, isolated Compose project."""

import base64
import json
import os
import shutil
import subprocess
import tempfile
import time
import uuid
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

SOURCE = Path(__file__).resolve().parents[1]
PROJECT = f"observability-check-{uuid.uuid4().hex[:12]}"
PASSWORD = "integration-test-password"
ENV = os.environ.copy()
ENV.update({
    "GRAFANA_ADMIN_USER": "admin",
    "GRAFANA_ADMIN_PASSWORD": PASSWORD,
    "GRAFANA_HOST_PORT": "0",
    "PROMETHEUS_HOST_PORT": "0",
    "IDENTITY_HOST_PORT": "0",
    "EVENTS_SERVICE_HOST_PORT": "0",
    "COMPRAS_SERVICE_HOST_PORT": "0",
    "IDENTITY_DB_HOST_PORT": "0",
    "EVENTS_DB_HOST_PORT": "0",
    "COMPRAS_DB_HOST_PORT": "0",
    "IDENTITY_ADMIN_PASSWORD": "integration-test-password",
    "IDENTITY_EVENTS_SERVICE_TOKEN": "integration-events-token",
    "IDENTITY_PURCHASES_SERVICE_TOKEN": "integration-purchases-token",
    "IDENTITY_SERVICE_CREDENTIALS_JSON": "",
})


def compose(root, *args, check=True, capture=False, env=ENV):
    return subprocess.run(
        ["docker", "compose", "-p", PROJECT, "-f", "compose.yaml", *args],
        cwd=root, env=env, check=check, text=True, capture_output=capture,
    )


def address(root, service, port):
    binding = compose(root, "port", service, str(port), capture=True).stdout.strip()
    return f"http://127.0.0.1:{binding.rsplit(':', 1)[1]}"


def get(url, auth=False):
    headers = {}
    if auth:
        token = base64.b64encode(f"admin:{PASSWORD}".encode()).decode()
        headers["Authorization"] = f"Basic {token}"
    with urlopen(Request(url, headers=headers), timeout=5) as response:
        return json.load(response)


def wait_for(description, callback, timeout=90):
    deadline = time.monotonic() + timeout
    last_error = None
    while time.monotonic() < deadline:
        try:
            result = callback()
            if result:
                return result
        except (HTTPError, URLError, OSError, KeyError, ValueError) as error:
            last_error = error
        time.sleep(2)
    raise AssertionError(f"Timed out waiting for {description}: {last_error}")


def verify(root):
    for password in ("", "admin"):
        env = {**ENV, "GRAFANA_ADMIN_PASSWORD": password}
        result = compose(root, "run", "--rm", "--no-deps", "grafana", check=False, capture=True, env=env)
        assert result.returncode != 0 and "Set GRAFANA_ADMIN_PASSWORD" in result.stderr
    compose(root, "up", "-d", "--build", "grafana")
    grafana = address(root, "grafana", 3000)
    assert compose(root, "port", "grafana", "3000", capture=True).stdout.strip().startswith("127.0.0.1:")
    dashboard = wait_for("Grafana dashboard", lambda: get(f"{grafana}/api/dashboards/uid/tp-topicos2-http-metrics", auth=True))
    targets = [target for panel in dashboard["dashboard"]["panels"] for target in panel.get("targets", [])]
    latency = [target["expr"] for target in targets if "histogram_quantile" in target["expr"]]
    assert len(latency) == 3 and all("http_request_duration_highr_seconds_bucket" in expr for expr in latency)

    services = {"identity-service": 8000, "events-service": 8000, "compras-service": 8000}
    for service, port in services.items():
        base = address(root, service, port)
        wait_for(f"{service} API", lambda: get(f"{base}/openapi.json"))

    def query(expression):
        params = urlencode({"query": expression})
        return get(f"{grafana}/api/datasources/proxy/uid/prometheus/api/v1/query?{params}", auth=True)["data"]["result"]

    def all_scraped():
        results = query('http_requests_total{handler="/openapi.json"}')
        return {item["metric"]["job"] for item in results} >= set(services)

    wait_for("API requests scraped through Grafana datasource", all_scraped)
    wait_for("high-resolution histogram", lambda: query('http_request_duration_highr_seconds_bucket{le="0.025"}'))
    assert not query('http_requests_total{handler=~"/metrics|/health"}')
    print("Observability integration: password, loopback, dashboard, scraping and metrics passed")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="observability-compose-") as directory:
        root = Path(directory)
        shutil.copy2(SOURCE / "compose.yaml", root / "compose.yaml")
        for folder in ("backend", "frontend", "observability"):
            shutil.copytree(SOURCE / folder, root / folder, ignore=shutil.ignore_patterns("node_modules", "dist", "__pycache__", ".pytest_cache", ".ruff_cache"))
        try:
            verify(root)
        finally:
            compose(root, "down", "--volumes", "--remove-orphans", check=False)
