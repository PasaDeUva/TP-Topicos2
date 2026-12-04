# Proposal

## Why

Los microservicios del backend (`identity-service`, `events-service` y `compras-service`) ya registran bitácoras HTTP en JSON hacia `stdout`, pero no cuentan con métricas agregadas ni tableros visuales para monitorear tráfico, tasas de error y percentiles de latencia (`p95`, `p99`) en tiempo real. Incorporar Prometheus y Grafana permite observar el comportamiento del sistema de forma visual y preparar el entorno para las pruebas de estrés de la Etapa III.

## What Changes

- Instrumentar los tres microservicios FastAPI (`identity-service`, `events-service`, `compras-service`) con `prometheus-fastapi-instrumentator` para exponer `/metrics`.
- Agregar los servicios `prometheus` y `grafana` en `compose.yaml` con configuración versionada de *scrape* y *provisioning* (datasource y dashboard inicial).
- Mantener intacto el middleware actual de bitácora JSON (`bitacora` / `request_log`) y el `X-Correlation-Id`.
- Documentar la decisión arquitectónica en [ADR-0015](../../../docs/adr/0015-observabilidad-metricas-prometheus-grafana.md).

## Capabilities

### New Capabilities

- `observabilidad-metricas`: Exposición de métricas HTTP en formato Prometheus desde los microservicios backend y visualización centralizada en Grafana.

### Modified Capabilities

<!-- Sin cambios de requisitos en capacidades existentes. -->

## Impact

- **Backend:** `backend/identity-service`, `backend/events-service` y `backend/compras-service` (`requirements.txt` y `app/main.py`).
- **Infraestructura local:** `compose.yaml`, `.env.example` (puertos opcionales) y nueva carpeta de configuración/provisioning para Prometheus y Grafana.
- **Documentación:** [ADR-0015](../../../docs/adr/0015-observabilidad-metricas-prometheus-grafana.md) y `README.md`.
