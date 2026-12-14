# Proposal

## Why

La Etapa II requiere una estrategia de cache compartido para el catálogo público de eventos, ubicación estructurada y una base web común sobre la cual puedan integrarse las funcionalidades de recomendaciones y asistente conversacional.

## What Changes

- Preparar la navegación web compartida, sesión y proxy de desarrollo en un único origen, junto con las vistas mínimas de catálogo y detalle de evento.
- **BREAKING:** exigir ciudad y provincia para crear eventos nuevos; preservar la consulta de eventos anteriores sin ubicación. Añadir imagen por URL opcional y búsqueda descriptiva paginada acotada por ciudad, provincia y rango de fechas (`GET /eventos/catalogo`).
- Incorporar cache-aside en `events-service` con Redis para datos descriptivos públicos, invalidación al modificar eventos, TTL de respaldo de 60 segundos y acceso a la fuente de datos si Redis falla.
- Mantener el inventario dinámico (cupos y estados de asientos) fuera del cache descriptivo compartido. Véase [ADR-0017](../../../docs/adr/0017-cache-catalogo-redis.md).

## Capabilities

### New Capabilities

- `cache-de-catalogo`: frescura y disponibilidad del cache de datos descriptivos públicos.

### Modified Capabilities

- `gestion-de-eventos`: ubicación estructurada obligatoria para eventos nuevos y búsqueda por ciudad y fecha conservando las consultas existentes.

## Impact

- `events-service` y el cliente web requieren cambios para exponer el catálogo descriptivo, ubicación estructurada y vistas públicas de catálogo y detalle. Los clientes que creen eventos deberán enviar ciudad y provincia.
- Redis se agrega al entorno de ejecución y verificación (`compose.yaml`). Las compras y reservas continúan validando contra sus fuentes de verdad.
- Se requieren pruebas de frescura, concurrencia de invalidación, paginación, compatibilidad retroactiva e indisponibilidad de Redis.
