# ADR-0018: Asistente conversacional para eventos

- Estado: Propuesto
- Fecha: 2026-12-06

## Contexto

La Etapa II incorporará consultas en lenguaje natural sobre eventos y recomendaciones personalizadas. El catálogo y la disponibilidad pertenecen a Eventos; las preferencias y el historial pertenecen a Compras. El asistente debe ofrecer información del sistema sin inventar eventos ni exponer datos de otras cuentas.

## Decisión

Se propone un módulo de asistente separado dentro de `compras-service`, con endpoint público `POST /asistente/mensajes`. Interpretará la intención con un modelo de lenguaje, validará sus resultados estructurados y consultará los servicios responsables antes de responder. Las tarjetas y enlaces se construyen a partir de eventos reales. El historial y las preferencias solo se utilizan para la cuenta autenticada. La búsqueda por ciudad y fecha estará disponible para visitantes con un límite de uso.

Para la presentación se propone usar un modelo local configurado en Ollama, accesible desde el entorno de Docker Compose. La variante concreta se elegirá después de evaluar calidad en español, recursos y latencia en el equipo de presentación. El uso de proveedores externos no está decidido ni se requiere para la primera integración.

## Consecuencias

### Positivas

- La interpretación conversacional se separa de las fuentes autorizadas de datos.
- El proveedor de IA puede evaluarse sin asumir que conoce el catálogo.

### Negativas

- Se agregan latencia, capacidad de cómputo y posibles fallos del proveedor.
- Se requieren controles de uso, validación de salida y protección de datos.
- Compras asume una responsabilidad adicional y el modelo local consume recursos del equipo de presentación.

## Alternativas consideradas

- **Respuesta basada solo en conocimiento del modelo:** descartada, podría inventar eventos o disponibilidad.
- **Búsqueda mediante formulario sin IA:** más simple y predecible, pero no satisface la experiencia conversacional solicitada.
- **Servicio de asistente independiente:** separa despliegue y fallos, pero añade infraestructura; se podrá evaluar si el módulo crece.
- **API externa como integración inicial:** evita ejecutar un modelo local, pero agrega dependencia de red, credenciales y condiciones del proveedor.
