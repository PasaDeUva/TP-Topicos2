# ADR-0020: Limitación de tasa en memoria para autenticación en Identity

- Estado: Propuesto
- Fecha: 2026-12-14

## Contexto

Los endpoints públicos de registro e inicio de sesión de `identity-service` (`POST /auth/register`, `POST /auth/login` y `POST /auth/web/login`) carecen de limitación de tasa, dejando expuesto al servicio ante ataques de fuerza bruta y *credential stuffing*. Actualmente `identity-service` no utiliza Redis ni comparte estado en caché con otros servicios.

## Decisión

Implementar un limitador de tasa en memoria mediante ventana deslizante protegido con lock de hilo (`threading.Lock`) en `identity-service`, evaluado por IP de origen y (en login) por correo electrónico normalizado. Los parámetros serán configurables por variables de entorno y al superar el umbral se responderá `429 Too Many Requests` con header `Retry-After`.

## Consecuencias

### Positivas

- Mitiga ataques automatizados de fuerza bruta y abuso de registro sin añadir nuevas dependencias de infraestructura ni modificar la topología de Redis.
- Mantiene la ejecución aislada y determinista en tests unitarios e integración de `identity-service`.

### Negativas

- El estado del limitador es local a cada proceso: si se despliegan múltiples réplicas de `identity-service`, los contadores no se comparten entre instancias.
- Ante un reinicio del servicio, las ventanas activas se restablecen.

## Alternativas consideradas

- **Usar Redis como almacenamiento compartido del rate limiter**: descartada por ahora para no introducir una nueva dependencia de arranque y testing en `identity-service`; la interfaz queda encapsulada para migrar a Redis si se requiere escalado horizontal.
- **Delegar el rate limiting únicamente a un reverse proxy externo**: descartada porque el entorno local actual no cuenta con un gateway productivo delante de `identity-service` y no protegería llamadas directas al servicio.
