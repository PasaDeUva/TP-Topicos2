# Design

## Context

La plataforma consta de `identity-service`, `events-service`, `compras-service` y `web-app` orquestados en `compose.yaml`. Ver `proposal.md` para la motivación.

Decisiones arquitectónicas relacionadas:
- [ADR-0019: Autenticación servicio-a-servicio para reservas entre Compras y Eventos](../../../docs/adr/0019-autenticacion-servicio-reservas.md)
- [ADR-0020: Limitación de tasa en memoria para autenticación en Identity](../../../docs/adr/0020-rate-limiting-autenticacion-identity.md)

Actualmente:
- `identity-service` ya implementa autenticación servicio-a-servicio mediante headers `X-Service-Id` y `X-Service-Token` (`app/service_auth.py`) con `secrets.compare_digest`.
- `events-service` expone `/eventos/{evento_id}/modalidades/{modalidad_id}/reservas` (y `DELETE` / `confirmar`) sin ninguna dependencia de autenticación, y `EventsClient` en `compras-service` (`app/events_client.py`) no envía credenciales de servicio.
- `compose.yaml` publica `grafana` en `127.0.0.1:3000`, pero publica las 3 bases de datos, los 3 backends, `web-app` y `prometheus` sin especificar `127.0.0.1:` (quedando en `0.0.0.0`).
- `identity-service` no cuenta con Redis configurado ni con limitación de tasa en `/auth/register`, `/auth/login` y `/auth/web/login`.

## Goals / Non-Goals

**Goals:**
- Impedir llamadas no autorizadas a los endpoints de reservas de `events-service`, permitiendo únicamente servicios autorizados (en particular `compras-service`).
- Evitar la exposición en `0.0.0.0` de todos los servicios en `compose.yaml` sin romper el flujo de desarrollo local en `localhost`.
- Limitar intentos repetidos de login y registro en `identity-service` devolviendo `429 Too Many Requests` + `Retry-After`.

**Non-Goals:**
- Reemplazar `npm run dev` de `web-app` por un servidor productivo con TLS ni implementar un API Gateway nuevo.
- Introducir Redis como dependencia obligatoria de `identity-service` en este cambio.
- Modificar los endpoints públicos de lectura de catálogo/eventos (`/eventos`, `/eventos/catalogo`, `/disponibilidad`).

## Decisions

### 1. Autenticación de servicio en reservas (`events-service` ↔ `compras-service`)
- **Decisión**: Validar localmente en `events-service` los headers `X-Service-Id` y `X-Service-Token` mediante una dependencia FastAPI (`authorize_reservations_service`) usando `secrets.compare_digest` contra credenciales configuradas por entorno (`RESERVATIONS_SERVICE_CREDENTIALS_JSON`, ej. con `service_id="purchases"` y `reservations_write: true`). Si faltan headers o no coinciden, responder `401`; si el servicio no tiene permiso `reservations_write`, responder `403`; si la configuración falta o es inválida, responder `503`. En `compras-service`, `EventsClient` enviará `X-Service-Id` y `X-Service-Token` en `reservar_entrada`, `liberar_reserva` y `confirmar_reserva`.
- **Alternativa considerada**: Delegar la verificación en `identity-service` por HTTP en cada reserva. Se descarta porque añade latencia de red y acoplamiento en la ruta crítica de concurrencia de reservas.

### 2. Restricción de puertos en `compose.yaml`
- **Decisión**: Anteponer `127.0.0.1:` a todos los mapeos `ports:` de `compose.yaml` (`web-app`, `events-db`, `identity-dev-db`, `compras-db`, `events-service`, `identity-service`, `compras-service`, `prometheus`, manteniendo `grafana` en `127.0.0.1`).
- **Alternativa considerada**: Eliminar `ports:` de las bases de datos y de los 3 backends. Se descarta para no romper debugging local en `localhost`, acceso directo a Swagger/DBs desde herramientas del desarrollador ni tests E2E locales.

### 3. Rate limiting en `identity-service`
- **Decisión**: Implementar un limitador en memoria basado en ventana deslizante (*sliding window*) protegido por `threading.Lock` (acorde al modelo síncrono de `identity-service`), configurable mediante variables de entorno (`AUTH_RATE_LIMIT_ENABLED`, `AUTH_RATE_LIMIT_MAX_ATTEMPTS`, `AUTH_RATE_LIMIT_WINDOW_SECONDS`). Se aplicará en `/auth/register`, `/auth/login` y `/auth/web/login` evaluando la IP de origen y, en login, también el email normalizado. Al exceder el límite, responde `429` con el esquema `ErrorOut` (`code: "rate_limit_exceeded"`) y header `Retry-After` en segundos.
- **Alternativa considerada**: Usar Redis como backend del rate limiter en `identity-service`. Se descarta por ahora porque `identity-service` no depende de Redis y añadiría infraestructura y configuración innecesarias para una única instancia local; la interfaz del limitador quedará encapsulada para poder sustituirse por Redis si se escala horizontalmente.

## Risks / Trade-offs

- **[Tests existentes de `events-service` que llaman a `/reservas` sin headers]** → Actualizar los fixtures/clientes de test (y `seed_demo.py` si correspondiera, aunque `seed_demo.py` opera vía `compras-service`) para enviar los headers de servicio válidos, además de agregar tests específicos de `401`/`403`.
- **[Rate limiter en memoria no compartido entre múltiples réplicas]** → Aceptable para instancia única en entorno académico; la abstracción encapsulada permite migrar a Redis a futuro sin cambiar los endpoints.
- **[Tests de `identity-service` realizando múltiples logins desde la misma IP]** → Configurar un umbral razonable por defecto (ej. 10 intentos / 60s) y permitir desactivar o ajustar los límites vía variables de entorno en fixtures de test.
