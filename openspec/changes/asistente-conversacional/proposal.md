# Proposal

## Why

La Etapa II incorpora un asistente conversacional para descubrir eventos en lenguaje natural, conservando el catálogo como fuente de información autorizada y el historial privado por cuenta. Según la comunicación docente, la Etapa III no se exige para la entrega.

## What Changes

- Incorporar un asistente web (`#asistente`) y el endpoint `POST /asistente/mensajes` en un módulo separado de `compras-service`. El chat será público para búsquedas por ciudad y fechas; preferencias e historial solo se usarán con la sesión autenticada del cliente.
- Usar una instancia local de Ollama configurada por quien levanta Docker Compose, con `qwen2.5:3b` como modelo predeterminado de la demo y override por `OLLAMA_MODEL`; las solicitudes de visitantes no usarán ni compartirán suscripciones personales.
- Permitir tres respuestas completadas diarias para visitantes, limitadas por IP y cookie aleatoria de dispositivo, y 30 por cuenta autenticada como valor inicial configurable. Los contadores se reinician a medianoche de Argentina; al agotar la cuota de visitante se solicita iniciar sesión.
- No descontar cuota por aclaraciones ni errores sin respuesta; aplicar un limitador de ráfagas independiente.
- Presentar tarjetas de eventos con enlaces al detalle; la disponibilidad se consulta en el detalle y no se promete en el chat sin verificarla.
- Consumir el catálogo descriptivo y las recomendaciones autenticadas definidos en `catalogo-cache` y `recomendaciones`; mostrar tarjetas con enlaces al detalle. La disponibilidad se consulta en el detalle y no se promete en el chat sin verificarla.
- Evaluar la variante local de Ollama en el equipo de presentación. Véase [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).

## Capabilities

### New Capabilities

- `asistente-conversacional`: consulta de eventos, aclaración de fechas, personalización autenticada y límites del chat.

### Modified Capabilities

- Ninguna.

## Impact

- `compras-service`, `events-service`, Redis, Ollama y el cliente web requieren integración para interpretar consultas, consultar catálogo/recomendaciones y aplicar límites de uso.
- Se requieren pruebas de interpretación, resolución de fechas relativas, aislamiento entre cuentas, concurrencia de cuotas y fallos del proveedor de IA, catálogo o Redis.
- Depende del catálogo descriptivo (`catalogo-cache`) y consume recomendaciones autenticadas (`recomendaciones`) para consultas personalizadas; puede desarrollarse inicialmente contra contratos simulados.
- Colas, devoluciones, búsqueda avanzada completa, pruebas de carga, pagos y compra por cantidad no forman parte de esta entrega; la consulta acotada por ciudad y fecha sí forma parte del asistente.
