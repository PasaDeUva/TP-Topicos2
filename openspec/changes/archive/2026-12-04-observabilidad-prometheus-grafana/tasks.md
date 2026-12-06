# Tasks

## 1. Instrumentación de métricas en microservicios backend

- [x] 1.1 Agregar `prometheus-fastapi-instrumentator` a `backend/identity-service/requirements.txt`, exponer `/metrics` en `backend/identity-service/app/main.py` y verificar con un test unitario que `GET /metrics` responde `200` sin afectar `request_log` ni `X-Correlation-Id`.
- [x] 1.2 Agregar `prometheus-fastapi-instrumentator` a `backend/events-service/requirements.txt`, exponer `/metrics` en `backend/events-service/app/main.py` y verificar con un test unitario que `GET /metrics` responde `200` sin afectar `bitacora` ni `X-Correlation-Id`.
- [x] 1.3 Agregar `prometheus-fastapi-instrumentator` a `backend/compras-service/requirements.txt`, exponer `/metrics` en `backend/compras-service/app/main.py` y verificar con un test unitario que `GET /metrics` responde `200` sin afectar `bitacora` ni `X-Correlation-Id`.

## 2. Configuración de Prometheus y Grafana

- [x] 2.1 Crear `observability/prometheus/prometheus.yml` con los *scrape jobs* de `identity-service:8000`, `events-service:8000` y `compras-service:8000` y validar la sintaxis YAML.
- [x] 2.2 Crear la configuración de *provisioning* en `observability/grafana/provisioning/` (datasource de Prometheus y tablero inicial con paneles de RPS, latencia `p50`/`p95`/`p99` y errores 4xx/5xx) y verificar que los archivos JSON/YAML son válidos.
- [x] 2.3 Agregar los servicios `prometheus` y `grafana` en `compose.yaml` y las variables de puerto opcionales en `.env.example`, verificando la sintaxis con `docker compose config`.
- [x] 2.4 Actualizar `README.md` documentando los endpoints de observabilidad (tablero de Grafana en `http://localhost:3000`, Prometheus y targets en `http://localhost:9090/targets`, y métricas crudas `/metrics` en `8001`, `8002` y `8003`) y cómo visualizarlos tras levantar Docker.

## 3. Verificación integrada

- [x] 3.1 Ejecutar la suite de tests backend (`docker compose run --rm backend-tests` o `pytest` por servicio) y confirmar que todos los tests pasan sin regresiones.
- [x] 3.2 Levantar el entorno con `docker compose up -d --build`, verificar que Prometheus (`http://localhost:9090/targets`) muestra los 3 servicios en estado `UP` y que Grafana (`http://localhost:3000`) muestra el tablero con datos tras enviar solicitudes de prueba.
