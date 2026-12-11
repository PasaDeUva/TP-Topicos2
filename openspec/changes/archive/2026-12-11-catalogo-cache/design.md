# Design

## Context

El catálogo actual en `events-service` incluye estados de asientos y aún no cuenta con ubicación estructurada ni cache compartido; Redis todavía no forma parte de Compose. Este cambio establece la base web común y el catálogo descriptivo cacheado que consumirán luego recomendaciones y el asistente conversacional.

## Goals / Non-Goals

**Goals:**
- Separar la información descriptiva compartida de la disponibilidad dinámica de asientos y cupos.
- Mantener el catálogo operativo ante indisponibilidad de Redis.
- Incorporar ubicación estructurada e imagen opcional conservando compatibilidad con eventos previos.
- Preparar la base web compartida (navegación por hash, sesión y proxy de Vite) con vistas de catálogo y detalle.

**Non-Goals:**
- Usar datos cacheados para decidir reservas, compras o permisos.
- Incorporar colas de venta, devoluciones o búsqueda avanzada completa.
- Implementar recomendaciones personalizadas o el asistente conversacional (abordados en cambios propios).

## Decisions

### Catálogo descriptivo y disponibilidad

Eventos provee una representación descriptiva pública separada de la respuesta actual que contiene estados de asientos. El catálogo descriptivo no constituye una garantía de stock: el detalle consulta inventario vigente y la reserva sigue siendo la operación autoritativa.

Eventos incorporará `ciudad` y `provincia` diferenciadas (`String(120)` nullable en migración Alembic `0003` para preservar registros previos), obligatorias al crear eventos nuevos (`POST /eventos`), e `imagen_url` opcional (`http`/`https`, máximo 500 caracteres); la UI mostrará una alternativa visual si falta o falla la imagen. Los eventos previos sin ubicación continuarán consultables y editables vía `PUT /eventos/{evento_id}` (conservando ubicación nula cuando ambos campos se omiten y respondiendo `400` si se envía solo uno), pero no serán coincidencias verificadas al filtrar por ciudad o provincia. La obligación de ubicación cambia el contrato de creación: se actualizan `events-service`, `suite-e2e-backend` y `verify_compose.py`, preservando las consultas existentes.

`GET /eventos/catalogo` ofrecerá filtros opcionales e independientes (`ciudad`, `provincia`, `fecha_desde`, `fecha_hasta`, `pagina`, `tamano`) permitiendo filtros parciales y devolverá `eventos`, `pagina` y `total_paginas` ordenados por `fecha ASC, id ASC`. Cada evento incluirá `id`, `nombre`, `descripcion` opcional, `fecha`, `ciudad`, `provincia`, `venue` (unificado con `Evento.venue` de `POST`/`GET /eventos`, reemplazando `lugar`), `imagen_url` opcional y `modalidades` (`id`, `nombre`, `tipo`), sin cupos, precios ni estados de asientos y excluyendo eventos inactivos. La página tendrá 20 resultados por defecto (`pagina >= 1`, `tamano >= 1`, máximo 100); una página fuera de rango (`pagina > total_paginas`) responderá `200` con `eventos: []` y el `total_paginas` real. El intervalo `fecha_desde`/`fecha_hasta` no excederá 365 días, incluirá ambos días en zona horaria de Argentina (`UTC-3`) y responderá `400 Bad Request` (`{"detail": "invalid query parameter"}`) ante rango invertido, rango > 365 días, fechas inválidas, filtros de texto en blanco o `pagina`/`tamano < 1`. La ruta estática precede a `/eventos/{evento_id}` en FastAPI. Los ejemplos concretos quedan publicados en `backend/events-service/README.md`.

### Cache-aside en Eventos

El [ADR-0017](../../../docs/adr/0017-cache-catalogo-redis.md) establece Redis compartido (`redis:7-alpine` en `compose.yaml` sin publicar puerto al host ni `depends_on` bloqueante desde `events-service`, con `REDIS_URL`, `CATALOGO_CACHE_TTL_SECONDS` máximo 60 y `REDIS_SOCKET_TIMEOUT_SECONDS`), TTL máximo de 60 segundos e invalidación después de confirmar creaciones, ediciones y bajas. La lectura en fallo de cache consulta directamente PostgreSQL; Redis no es fuente de verdad.

Para evitar que una lectura iniciada antes de una escritura confirmada repueble datos obsoletos tras una invalidación exitosa, se mantiene `eventos:catalogo:version` incrementada (`INCR`) tras confirmar cada alta, edición o baja, y las entradas del catálogo se guardan bajo `eventos:catalogo:v{version}:{sha256_de_filtros}`. Un script Lua de lectura lee versión y valor atómicamente; al publicar, otro script Lua verifica que la versión vigente siga coincidiendo con la observada antes de consultar PostgreSQL y publica con `PSETEX` usando el TTL restante en milisegundos contado desde la lectura original (`<= 60s`), descartando la escritura si la versión cambió, el presupuesto expiró o Redis falló al iniciar la lectura. Ante fallos de Redis en lectura, escritura o invalidación, `events-service` responde desde PostgreSQL sin propagar errores ni bloquear escrituras.

### Base web compartida

La presentación usará Docker Compose como entorno local de desarrollo y un único origen web; el proxy de Vite dirigirá las rutas a los servicios. Se preparará una base común de navegación y sesión antes de integrar los verticales, preservando acceso y administración. Las rutas base acordadas son `#catalogo` (inicio público), `#eventos/:id` y `#cuenta`. El catálogo y el detalle serán públicos; los recorridos protegidos solicitan sesión y regresan a la pantalla de origen sin ejecutar automáticamente una compra.

### Alternativas

El cache local en memoria evita incorporar Redis, pero no comparte invalidación entre instancias, como se detalla en el [ADR-0017](../../../docs/adr/0017-cache-catalogo-redis.md).

## Risks / Trade-offs

- **[Redis inaccesible o invalidación concurrente]** → Acceder a PostgreSQL ante fallo, usar expiración acotada (TTL máximo de 60 segundos) y probar carreras de lectura/escritura.
- **[Datos dinámicos en cache compartido]** → Excluir cupos y estados de asientos de `GET /eventos/catalogo` y del cache descriptivo.
- **[Clientes existentes de `POST /eventos`]** → Actualizar clientes y pruebas para enviar ciudad y provincia, conservando la consulta de eventos previos sin ubicación.

## Migration Plan

1. Incorporar Redis en `compose.yaml` y configuración opcional con fallback, junto con la representación descriptiva, sin romper endpoints existentes.
2. Preparar la navegación compartida, proxy de desarrollo y vistas de catálogo y detalle.
3. Migrar ciudad, provincia e imagen opcional en Eventos, exponer `GET /eventos/catalogo` y conectar los campos descriptivos al cache.
4. Verificar frescura, carreras, caída de Redis, compatibilidad de consultas previas e integración web. Para revertir, desactivar el uso de Redis y retirar la ruta de catálogo descriptivo.
