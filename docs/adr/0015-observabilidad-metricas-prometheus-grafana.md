# ADR-0015: Observabilidad de métricas HTTP con Prometheus y Grafana

- Estado: Propuesto
- Fecha: 2026-12-04

## Contexto

Los microservicios del backend (`identity-service`, `events-service` y `compras-service`) ya emiten bitácoras HTTP estructuradas en JSON hacia `stdout` con medición de tiempos y `X-Correlation-Id`. Sin embargo, leer líneas de log individuales no permite visualizar tendencias agregadas de tráfico, percentiles de latencia (`p95`, `p99`) ni tasas de error en tiempo real, capacidades necesarias especialmente para evaluar la plataforma bajo carga en la Etapa III.

## Decisión

Incorporar recolección y visualización de métricas HTTP mediante **Prometheus** y **Grafana** en el entorno Docker Compose:

- Instrumentar cada microservicio FastAPI con `prometheus-fastapi-instrumentator` para exponer el endpoint `/metrics` en formato Prometheus sin modificar la lógica de negocio ni las bitácoras JSON existentes.
- Agregar los servicios `prometheus` y `grafana` en `compose.yaml` con configuración de *scrape* y *provisioning* versionada en el repositorio (datasource de Prometheus y dashboard inicial).

## Consecuencias

### Positivas

- Visibilidad inmediata en tiempo real de RPS, latencia (`p50`, `p95`, `p99`) y tasas de errores 4xx/5xx por servicio y endpoint.
- Integración mínima en los microservicios (sin impacto en la base de datos transaccional ni en el middleware de bitácora JSON).
- Entorno reproducible mediante `docker compose up` con dashboard preconfigurado.

### Negativas

- Aumenta levemente el consumo de memoria del entorno local por los dos contenedores adicionales (`prometheus` y `grafana`).
- Las métricas muestran datos agregados y no reemplazan la consulta de logs por `correlation_id` cuando se necesita depurar una solicitud puntual.

## Alternativas consideradas

- **Dozzle (visor de logs de contenedores):** más simple para inspeccionar logs en vivo, pero no ofrece gráficos históricos ni percentiles de latencia para pruebas de estrés.
- **Grafana + Loki + Promtail:** permite consultar logs JSON en Grafana, pero agrega mayor complejidad de configuración para obtener métricas numéricas de latencia en comparación con Prometheus.
