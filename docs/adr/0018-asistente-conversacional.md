# ADR-0018: Asistente conversacional para eventos

- Estado: Propuesto
- Fecha: 2026-12-06

## Contexto

La Etapa II incorporará consultas en lenguaje natural sobre eventos y recomendaciones personalizadas. El catálogo y la disponibilidad pertenecen a Eventos; las preferencias y el historial pertenecen a Compras. El asistente debe ofrecer información del sistema sin inventar eventos ni exponer datos de otras cuentas.

## Decisión

Se propone un endpoint de asistente que interpreta la intención con un modelo de lenguaje, valida sus resultados estructurados y consulta los servicios responsables antes de responder. Las tarjetas y enlaces se construyen a partir de eventos reales. El historial y las preferencias solo se utilizan para la cuenta autenticada. La búsqueda por ciudad y fecha estará disponible para visitantes con un límite de uso.

La ubicación definitiva del endpoint y la elección de proveedor, modelo y despliegue quedan pendientes de evaluación. Se probará una opción local liviana y una alternativa externa según disponibilidad, costo, privacidad y latencia, sin introducir una dependencia de producto específica como decisión aceptada.

## Consecuencias

### Positivas

- La interpretación conversacional se separa de las fuentes autorizadas de datos.
- El proveedor de IA puede evaluarse sin asumir que conoce el catálogo.

### Negativas

- Se agregan latencia, capacidad de cómputo y posibles fallos del proveedor.
- Se requieren controles de uso, validación de salida y protección de datos.

## Alternativas consideradas

- **Respuesta basada solo en conocimiento del modelo:** descartada, podría inventar eventos o disponibilidad.
- **Búsqueda mediante formulario sin IA:** más simple y predecible, pero no satisface la experiencia conversacional solicitada.
