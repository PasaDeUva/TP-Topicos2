# Design

## Context

Ver `proposal.md` para la motivación y [ADR-0015](../../../docs/adr/0015-observabilidad-metricas-prometheus-grafana.md) para la decisión arquitectónica. Actualmente `identity-service`, `events-service` y `compras-service` corren sobre FastAPI en Docker Compose (`compose.yaml`) y ya cuentan con middleware de bitácora JSON (`bitacora` / `request_log`).

## Goals / Non-Goals

**Goals:**
- Exponer `/metrics` en los tres microservicios FastAPI con el menor cambio de código posible.
- Levantar `prometheus` y `grafana` en `compose.yaml` con configuración versionada (sin pasos manuales tras `docker compose up`).
- Mantener sin cambios el comportamiento funcional, la bitácora JSON y los tests existentes.

**Non-Goals:**
- Recolección o visualización centralizada de logs en Grafana (Loki/Promtail) ni trazas distribuidas (OpenTelemetry/Tempo).
- Alertas externas (Slack/email) o persistencia de métricas fuera de volúmenes locales de Docker.
- Instrumentación de métricas custom de negocio (solo métricas HTTP estándar por servicio y ruta).

## Decisions

1. **Instrumentación con `prometheus-fastapi-instrumentator`:**
   - Se agrega la librería en `requirements.txt` de cada servicio y se registra `Instrumentator().instrument(app).expose(app)` al inicializar `app` en `app/main.py`.
   - Alternativa descartada: escribir métricas manuales con `prometheus_client` dentro del middleware `bitacora`/`request_log`. Se descarta para evitar duplicar lógica de histogramas, normalización de rutas parametrizadas (`/events/{id}`) y manejo de etiquetas estándar.

2. **Configuración y *provisioning* versionado en el repositorio:**
   - Se crea una carpeta `observability/` (o `infra/observability/`) con:
     - `prometheus/prometheus.yml` con *scrape jobs* para `identity-service:8000`, `events-service:8000` y `compras-service:8000`.
     - `grafana/provisioning/datasources/prometheus.yml` apuntando a `http://prometheus:9090`.
     - `grafana/provisioning/dashboards/` con el proveedor y un JSON de dashboard con paneles de RPS, latencia (`p50`, `p95`, `p99`) y errores 4xx/5xx.
   - Alternativa descartada: configurar datasource y dashboard manualmente desde la UI de Grafana, porque se perdería reproducibilidad entre máquinas del equipo.

3. **Puertos configurables por variables de entorno:**
   - Exponer Prometheus (`PROMETHEUS_HOST_PORT:-9090`) y Grafana (`GRAFANA_HOST_PORT:-3000`) siguiendo la convención existente en `compose.yaml` y `.env.example`.

## Risks / Trade-offs

- **[Cardinalidad de rutas en métricas]** → `prometheus-fastapi-instrumentator` agrupa por ruta FastAPI (template) por defecto, evitando explosión de series por IDs dinámicos.
- **[Exposición de `/metrics`]** → En entorno local queda accesible sin autenticación para simplificar el *scrape* de Prometheus; si se despliega en producción deberá restringirse a red interna.
- **[Consumo de recursos locales]** → Dos contenedores adicionales (`prom/prometheus` y `grafana/grafana`) aumentan levemente la RAM usada por Docker Compose, mitigado manteniendo retención local acotada.
