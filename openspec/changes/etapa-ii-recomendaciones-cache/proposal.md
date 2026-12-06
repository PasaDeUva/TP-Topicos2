# Proposal

## Why

La Etapa II requiere recomendaciones personalizadas y una estrategia de cache. Actualmente el catálogo no cuenta con preferencias de cliente ni con cache compartido para sus datos descriptivos.

## What Changes

- Incorporar preferencias editables de texto, lugar, fecha y modalidad para ordenar recomendaciones; usar el historial de compras cuando no existan preferencias y próximos eventos disponibles cuando tampoco haya historial.
- Ubicar las recomendaciones y preferencias en un módulo de `compras-service`, integrando la identidad del cliente, su historial y el catálogo; véase [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md).
- Incorporar cache-aside en `events-service` con Redis para datos descriptivos públicos, invalidación al modificar eventos, TTL de respaldo de 60 segundos y acceso a la fuente de datos si Redis falla.
- Mantener el inventario dinámico y las recomendaciones personalizadas fuera del cache compartido inicial. Véase [ADR-0015](../../../docs/adr/0015-cache-catalogo-redis.md).

## Capabilities

### New Capabilities

- `recomendaciones-de-eventos`: preferencias del cliente, orden de recomendaciones y comportamiento sin historial.
- `cache-de-catalogo`: frescura y disponibilidad del cache de datos descriptivos públicos.

### Modified Capabilities

Ninguna: los contratos existentes de inventario y compras se conservan.

## Impact

- Eventos, Compras, Identity y el cliente web pueden requerir integración para consultar catálogo, historial y preferencias; los contratos concretos están pendientes de diseño.
- Redis se agrega al entorno de ejecución y verificación. Las compras y reservas continúan validando contra sus fuentes de verdad.
- Se requieren pruebas de personalización, aislamiento entre clientes, frescura, concurrencia e indisponibilidad de Redis.
