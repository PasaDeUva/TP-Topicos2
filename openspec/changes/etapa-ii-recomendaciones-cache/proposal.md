# Proposal

## Why

La Etapa II requiere recomendaciones personalizadas y una estrategia de cache. Se incorpora además un asistente conversacional para descubrir eventos, conservando el catálogo como fuente de información y el historial privado por cuenta. Según la comunicación docente, la Etapa III no se exige para la entrega.

## What Changes

- Incorporar preferencias editables de texto, lugar, fecha y modalidad para ordenar recomendaciones; usar el historial de compras cuando no existan preferencias y próximos eventos disponibles cuando tampoco haya historial.
- Incorporar un asistente web y un endpoint de consultas en lenguaje natural, públicos para búsqueda y personalizados mediante historial solo con sesión de cliente.
- Permitir tres consultas de visitante por ventana de 24 horas mediante controles por IP y dispositivo; luego solicitar inicio de sesión. Definir límites también para usuarios autenticados.
- Incorporar ciudad y provincia al catálogo, búsqueda acotada por ubicación y fechas, y tarjetas con enlaces al evento. La disponibilidad se consulta en el detalle y no se promete en el chat sin verificarla.
- Ubicar las recomendaciones y preferencias en un módulo de `compras-service`, integrando la identidad del cliente, su historial y el catálogo; véase [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md).
- Incorporar cache-aside en `events-service` con Redis para datos descriptivos públicos, invalidación al modificar eventos, TTL de respaldo de 60 segundos y acceso a la fuente de datos si Redis falla.
- Mantener el inventario dinámico y las recomendaciones personalizadas fuera del cache compartido inicial. Véase [ADR-0017](../../../docs/adr/0017-cache-catalogo-redis.md).

## Capabilities

### New Capabilities

- `recomendaciones-de-eventos`: preferencias del cliente, orden de recomendaciones y comportamiento sin historial.
- `cache-de-catalogo`: frescura y disponibilidad del cache de datos descriptivos públicos.
- `asistente-conversacional`: consulta de eventos, aclaración de fechas y límites del chat.

### Modified Capabilities

- `gestion-de-eventos`: ubicación estructurada y búsqueda por ciudad y fecha sin romper las consultas existentes.

## Impact

- Eventos, Compras, Identity y el cliente web pueden requerir integración para consultar catálogo, historial y preferencias; los contratos concretos están pendientes de diseño.
- Redis se agrega al entorno de ejecución y verificación. Las compras y reservas continúan validando contra sus fuentes de verdad.
- Se requieren pruebas de personalización, aislamiento entre clientes, frescura, concurrencia e indisponibilidad de Redis.
- Se evaluará un modelo local y una alternativa externa; la decisión de integración se describe como propuesta en [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).
- Colas, devoluciones, búsqueda avanzada completa, pruebas de carga, pagos y compra por cantidad no forman parte de esta entrega; la consulta acotada por ciudad y fecha sí forma parte del asistente.
