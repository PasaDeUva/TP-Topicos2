# ADR-0016: Módulo de recomendaciones en Compras

- Estado: Propuesto
- Fecha: 2026-11-30

## Contexto

La Etapa II necesita ordenar eventos según preferencias explícitas o el historial de compras del cliente. `compras-service` ya protege el historial por cuenta y consulta el catálogo de `events-service`; no existe un servicio de recomendaciones separado.

## Decisión

La lógica inicial de recomendaciones residirá en un módulo separado de `compras-service`. El módulo gestionará las preferencias del cliente y usará el historial propio de Compras y los datos públicos de Eventos. La identidad de la cuenta se obtendrá de la sesión autenticada. La integración conservará la propiedad de los datos de cada servicio.

Esta ubicación no presupone un algoritmo ni un servicio externo de recomendación. Si el alcance evoluciona, se podrá evaluar la extracción del módulo como servicio independiente.

## Consecuencias

### Positivas

- Se reutilizan el historial y la autorización existentes sin agregar un despliegue de aplicación.
- Un módulo separado facilita probar y evolucionar el criterio de recomendaciones.

### Negativas

- Compras asume la responsabilidad adicional de preferencias y recomendaciones.
- Las recomendaciones dependen de la disponibilidad de los datos necesarios del catálogo.
- La extracción futura requeriría migrar preferencias y definir contratos entre servicios.

## Alternativas consideradas

- **Servicio de recomendaciones independiente:** separa el despliegue y la responsabilidad, pero agrega infraestructura e integración para el alcance inicial.
- **Módulo en Eventos:** acerca el recomendador al catálogo, pero requiere acceder al historial de Compras y mezcla catálogo con preferencias personales.
