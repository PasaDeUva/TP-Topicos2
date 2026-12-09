# Proposal

## Why

La Etapa II incorpora un asistente conversacional para descubrir eventos en lenguaje natural, conservando el catálogo como fuente de información autorizada y el historial privado por cuenta. Según la comunicación docente, la Etapa III no se exige para la entrega.

## What Changes

- Incorporar un asistente web (`#asistente`) y el endpoint `POST /asistente/mensajes` de consultas en lenguaje natural, públicos para búsqueda por ciudad y fechas y personalizados mediante historial/preferencias solo con sesión de cliente.
- Permitir tres consultas diarias de visitante mediante controles por IP y dispositivo y 30 por cuenta autenticada como valor inicial configurable, con reinicio a medianoche de Argentina; solicitar inicio de sesión al visitante que alcance su límite.
- Presentar tarjetas de eventos con enlaces al detalle; la disponibilidad se consulta en el detalle y no se promete en el chat sin verificarla.
- Ubicar el asistente inicialmente en un módulo separado dentro de `compras-service`, usando un modelo local configurado en Ollama; el modelo concreto y su rendimiento se evaluarán en el equipo de presentación. Véase [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).

## Capabilities

### New Capabilities

- `asistente-conversacional`: consulta de eventos, aclaración de fechas, personalización autenticada y límites del chat.

### Modified Capabilities

- Ninguna.

## Impact

- `compras-service`, `events-service`, Identity, Redis y el cliente web requieren integración para interpretar consultas, consultar catálogo/recomendaciones y aplicar límites de uso.
- Se requieren pruebas de interpretación, resolución de fechas relativas, aislamiento entre cuentas, concurrencia de cuotas y fallos del proveedor de IA, catálogo o Redis.
- Depende del catálogo descriptivo (`catalogo-cache`) y consume recomendaciones autenticadas (`recomendaciones`) para consultas personalizadas; puede desarrollarse inicialmente contra contratos simulados.
- Colas, devoluciones, búsqueda avanzada completa, pruebas de carga, pagos y compra por cantidad no forman parte de esta entrega; la consulta acotada por ciudad y fecha sí forma parte del asistente.
