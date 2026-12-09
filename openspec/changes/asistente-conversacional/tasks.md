# Tasks

## 1. Definición técnica y evaluación de modelo

- [ ] 1.1 Evaluar variantes locales compatibles con Ollama con consultas en español y el hardware objetivo; documentar modelo, recursos, latencia y puesta en marcha antes de implementar el adaptador.
- [ ] 1.2 Documentar los detalles pendientes de respuestas (`POST /asistente/mensajes`), referencias de conversación, conservación de contadores y control de ráfagas; verificar los escenarios con el equipo.

## 2. Backend del asistente y control de uso

- [ ] 2.1 Implementar el endpoint `POST /asistente/mensajes` y adaptador del modelo con salida validada y consulta de catálogo; probar ausencia de resultados, salida inválida y fallos del modelo o Eventos.
- [ ] 2.2 Resolver fechas relativas con reloj y zona horaria definidos; probar lunes a jueves, viernes a domingo, cambio de mes y fecha explícita.
- [ ] 2.3 Implementar límites diarios atómicos y compartidos en Redis: tres consultas anónimas por IP y cookie de dispositivo y 30 configurables por cuenta, con reinicio a medianoche de Argentina; probar concurrencia, aclaraciones, errores, IP compartida y caída de Redis.
- [ ] 2.4 Integrar recomendaciones autenticadas sin exponer historial de otras cuentas; probar aislamiento, sesión inválida y consultas de visitantes.

## 3. Interfaz web del chat

- [ ] 3.1 Incorporar chat web (`#asistente`) con tarjetas y enlace al detalle, aclaración de fechas y estados de carga, límite, vacío y error; verificar accesibilidad y navegación.

## 4. Verificación integrada del asistente

- [ ] 4.1 Verificar con servicios reales y un proveedor de IA controlado el recorrido público y autenticado, la búsqueda por ciudad y fechas y la exclusión de datos inventados.
- [ ] 4.2 Verificar fallos del proveedor, Eventos y almacenamiento de límites, además de la ausencia de datos privados en respuestas y logs.
- [ ] 4.3 Documentar el alcance final tras la comunicación docente: la Etapa III no se exige; colas, devoluciones, búsqueda avanzada completa y pruebas de carga quedan fuera de esta entrega.

## Workflow follow-up

- Validar y archivar el change después de completar la implementación y revisión.
