# Proposal

## Why

La Etapa II requiere recomendaciones personalizadas y una estrategia de cache. Se incorpora además un asistente conversacional para descubrir eventos, conservando el catálogo como fuente de información y el historial privado por cuenta. Según la comunicación docente, la Etapa III no se exige para la entrega.

## What Changes

- Incorporar preferencias editables de texto, lugar, rango de fechas y modalidad para ordenar recomendaciones; usar el historial de compras cuando no existan preferencias y próximos eventos disponibles cuando tampoco haya historial.
- Incorporar un asistente web y un endpoint de consultas en lenguaje natural, públicos para búsqueda y personalizados mediante historial solo con sesión de cliente.
- Permitir tres consultas diarias de visitante mediante controles por IP y dispositivo y 30 por cuenta autenticada como valor inicial configurable, con reinicio a medianoche de Argentina; solicitar inicio de sesión al visitante que alcance su límite.
- **BREAKING:** exigir ciudad y provincia para crear eventos nuevos; preservar la consulta de eventos anteriores sin ubicación. Añadir imagen por URL opcional, búsqueda descriptiva acotada por ubicación y fechas, y tarjetas con enlaces al evento. La disponibilidad se consulta en el detalle y no se promete en el chat sin verificarla.
- Preparar la navegación compartida y las vistas web mínimas de catálogo, detalle, compra de una entrada y compras propias para conectar los recorridos.
- Ubicar las recomendaciones y preferencias en un módulo de `compras-service`, integrando la identidad del cliente, su historial y el catálogo; véase [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md).
- Incorporar cache-aside en `events-service` con Redis para datos descriptivos públicos, invalidación al modificar eventos, TTL de respaldo de 60 segundos y acceso a la fuente de datos si Redis falla.
- Mantener el inventario dinámico y las recomendaciones personalizadas fuera del cache compartido inicial. Véase [ADR-0017](../../../docs/adr/0017-cache-catalogo-redis.md).

## Capabilities

### New Capabilities

- `recomendaciones-de-eventos`: preferencias del cliente, orden de recomendaciones y comportamiento sin historial.
- `cache-de-catalogo`: frescura y disponibilidad del cache de datos descriptivos públicos.
- `asistente-conversacional`: consulta de eventos, aclaración de fechas y límites del chat.
- `catalogo-eventos-web`: consulta pública paginada del catálogo, búsqueda por ubicación y fechas, detalle de evento y disponibilidad en tiempo real desde la web.

### Modified Capabilities

- `gestion-de-eventos`: ubicación estructurada obligatoria para eventos nuevos y búsqueda por ciudad y fecha conservando las consultas existentes.

## Impact

- Eventos, Compras, Identity y el cliente web requieren integración para consultar catálogo, historial y preferencias. Los clientes que creen eventos deberán enviar ciudad y provincia.
- Redis se agrega al entorno de ejecución y verificación. Las compras y reservas continúan validando contra sus fuentes de verdad.
- Se requieren pruebas de personalización, aislamiento entre clientes, frescura, concurrencia e indisponibilidad de Redis.
- El asistente usará inicialmente un modelo local configurado en Ollama; el modelo concreto y su rendimiento se evaluarán en el equipo de presentación. Véase [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).
- Colas, devoluciones, búsqueda avanzada completa, pruebas de carga, pagos y compra por cantidad no forman parte de esta entrega; la consulta acotada por ciudad y fecha sí forma parte del asistente.
