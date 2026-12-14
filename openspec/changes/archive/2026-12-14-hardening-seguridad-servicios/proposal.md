# Proposal

## Why

Una auditoría de seguridad sobre el entorno y los microservicios detectó tres exposiciones críticas: los endpoints de reservas de `events-service` no exigen autenticación, `compose.yaml` publica bases de datos, microservicios internos y Prometheus en `0.0.0.0`, y `identity-service` no limita intentos de registro o inicio de sesión contra fuerza bruta. Corregir estos tres frentes reduce la superficie de ataque tanto en desarrollo local como en futuros despliegues.

## What Changes

- **Autenticación de servicio en reservas (`events-service` ↔ `compras-service`)**:
  - Exigir headers `X-Service-Id` y `X-Service-Token` válidos en `POST /eventos/{evento_id}/modalidades/{modalidad_id}/reservas`, `DELETE /eventos/{evento_id}/modalidades/{modalidad_id}/reservas/{reserva_id}` y `POST /eventos/{evento_id}/modalidades/{modalidad_id}/reservas/{reserva_id}/confirmar`.
  - Actualizar `EventsClient` en `compras-service` para enviar las credenciales de servicio al operar reservas.
- **Restricción de puertos en `compose.yaml`**:
  - Vincular a `127.0.0.1` los puertos que requieren acceso desde el host (bases de datos para inspección local, `prometheus` y `web-app`) y evaluar/restringir los puertos directos de los backends que ya se consumen por red interna o proxy de `web-app`.
- **Rate limiting en `identity-service`**:
  - Limitar la tasa de solicitudes en `/auth/register`, `/auth/login` y `/auth/web/login` por IP de cliente (y/o email normalizado en login), devolviendo `429 Too Many Requests` al superar el umbral configurado.

## Capabilities

### New Capabilities

_(Ninguna)_

### Modified Capabilities

- `concurrencia-de-reservas`: Exigir autenticación de servicio (`X-Service-Id` / `X-Service-Token`) para crear, liberar y confirmar reservas en `events-service`.
- `local-environment`: Restringir los puertos publicados en `compose.yaml` a `127.0.0.1` (y evitar exposición innecesaria en `0.0.0.0`).
- `acceso-cuenta-web`: Incorporar rate limiting en registro e inicio de sesión (web y API) en `identity-service` con respuesta `429`.

## Impact

- `backend/events-service`: dependencia de autenticación de servicio en `app/routers.py`, configuración de tokens autorizados y tests de integración/e2e.
- `backend/compras-service`: envío de headers de servicio en `app/events_client.py`, configuración y tests.
- `backend/identity-service`: middleware/dependencia de rate limiting en `app/main.py` (y store en memoria o Redis según diseño), configuración y tests.
- `compose.yaml` y `.env.example`: mapeo de puertos con `127.0.0.1:` y nuevas variables de entorno para token de servicio en `events-service` y parámetros de rate limiting.
