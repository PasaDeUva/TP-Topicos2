# Tasks

## 1. Autenticación de servicio en reservas (`events-service` y `compras-service`)

- [x] 1.1 Agregar validación de credenciales de servicio (`X-Service-Id` y `X-Service-Token` con `secrets.compare_digest` y permiso `reservations_write`) en `backend/events-service/app/identity.py` y `identity_config.py`, aplicándola con `Depends(...)` a `crear_reserva`, `liberar_reserva` y `confirmar_reserva` en `backend/events-service/app/routers.py`; verificar con tests unitarios/integración de `events-service` que las solicitudes sin credenciales o con credenciales inválidas respondan `401`/`403` y las autorizadas funcionen como antes.
- [x] 1.2 Actualizar `EventsClient` (`reservar_entrada`, `liberar_reserva`, `confirmar_reserva`) y la configuración en `backend/compras-service` para enviar `X-Service-Id` y `X-Service-Token` al operar reservas contra `events-service`; verificar con la suite de tests de `compras-service` que los headers se envían y los flujos de compra siguen pasando.

## 2. Restricción de puertos y configuración en `compose.yaml`

- [x] 2.1 Prefijar con `127.0.0.1:` todos los mapeos `ports:` de `compose.yaml` (`web-app`, `events-db`, `identity-dev-db`, `compras-db`, `events-service`, `identity-service`, `compras-service`, `prometheus`) y agregar las variables de entorno necesarias para el token de servicio de reservas en `compose.yaml`, `.env.example` y `.env`; verificar con `docker compose config` que la sintaxis es válida y todos los puertos publicados apuntan a `127.0.0.1`.

## 3. Rate limiting en `identity-service`

- [x] 3.1 Implementar el limitador en memoria de ventana deslizante en `backend/identity-service` (configurable vía `AUTH_RATE_LIMIT_ENABLED`, `AUTH_RATE_LIMIT_MAX_ATTEMPTS`, `AUTH_RATE_LIMIT_WINDOW_SECONDS`) y aplicarlo a `POST /auth/register`, `POST /auth/login` y `POST /auth/web/login` devolviendo `429` con `ErrorOut` y header `Retry-After` al exceder el límite.
- [x] 3.2 Agregar tests en `backend/identity-service/tests/` que verifiquen el bloqueo `429` + `Retry-After` al superar el umbral en registro y login (API y web) y la recuperación tras vencer la ventana, ejecutando `pytest` en `identity-service`.

## 4. Verificación integral

- [x] 4.1 Ejecutar la suite completa de tests backend (`docker compose run --rm backend-tests` o `pytest` por servicio) y comprobar que todos los tests pasan sin regresiones.
