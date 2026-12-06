# Tasks

## 1. Catálogo descriptivo y cache

- [ ] 1.1 Exponer en Eventos una representación descriptiva sin estados de asientos, conservando los endpoints actuales; verificar sus campos y compatibilidad con pruebas de API.
- [ ] 1.2 Incorporar Redis al entorno local y configurar el cache-aside descriptivo con TTL máximo de 60 segundos; probar aciertos, expiración y acceso a la fuente ante fallos.
- [ ] 1.3 Invalidar el cache al crear, editar o dar de baja eventos; probar invalidación exitosa, fallida y lecturas concurrentes que intenten repoblar datos anteriores.
- [ ] 1.4 Documentar configuración, fallback y límites del cache; verificar que inventario dinámico y datos personalizados no se guarden en el cache descriptivo compartido.

## 2. Preferencias y recomendaciones

- [ ] 2.1 Persistir preferencias por cuenta en Compras mediante migración y exponer consulta, edición y eliminación autenticadas; probar persistencia, autorización y aislamiento entre clientes.
- [ ] 2.2 Implementar el módulo de recomendaciones que consulte el catálogo y disponibilidad vigente de Eventos y el historial propio; probar la integración y el manejo de indisponibilidad.
- [ ] 2.3 Implementar y documentar un orden determinista por preferencias explícitas y por historial en ausencia de preferencias; probar coincidencias parciales, empates y atributos faltantes.
- [ ] 2.4 Mostrar próximos eventos disponibles por fecha a clientes sin preferencias ni historial; probar eventos pasados, inactivos, agotados y ausencia de resultados.
- [ ] 2.5 Incorporar a la interfaz web la edición de preferencias y visualización de recomendaciones; probar carga, modificación, eliminación, estado vacío y sesión inválida.

## 3. Verificación multiservicio

- [ ] 3.1 Extender la suite E2E para verificar preferencias, historial, cliente nuevo y aislamiento de cuentas con los servicios reales.
- [ ] 3.2 Verificar con Redis real las actualizaciones del catálogo, el TTL y el fallback ante caída; ejecutar las pruebas relevantes de Eventos, Compras y frontend.

## 4. Ubicación y consulta del catálogo

- [ ] 4.1 Definir y migrar ciudad, provincia e imagen opcional para eventos, preservando registros anteriores; probar alta, edición y compatibilidad.
- [ ] 4.2 Exponer búsqueda paginada por ciudad, provincia y rango temporal; probar filtros, límites, eventos inactivos y ubicación desconocida.
- [ ] 4.3 Incorporar los campos descriptivos al cache y verificar invalidación, representación sin stock y compatibilidad con las consultas existentes.

## 5. Asistente y control de uso

- [ ] 5.1 Evaluar una opción local y una externa con consultas representativas en español, hardware objetivo, latencia, costo y privacidad; documentar la elección y actualizar el ADR antes de implementar el adaptador.
- [ ] 5.2 Resolver y documentar el contrato de inicio y renovación de la ventana de 24 horas, qué mensajes consumen cuota, límites de usuarios autenticados y comportamiento ante fallo del control; verificar los escenarios con el equipo.
- [ ] 5.3 Implementar el endpoint y adaptador del modelo con salida validada y consulta de catálogo; probar ausencia de resultados, salida inválida y fallos del modelo o Eventos.
- [ ] 5.4 Resolver fechas relativas con reloj y zona horaria definidos; probar lunes a jueves, viernes a domingo, cambio de mes y fecha explícita.
- [ ] 5.5 Implementar límites atómicos y compartidos por IP y dispositivo, con tres consultas anónimas por 24 horas; probar concurrencia, expiración, IP compartida e inicio de sesión.
- [ ] 5.6 Integrar recomendaciones autenticadas sin exponer historial de otras cuentas; probar aislamiento, sesión inválida y consultas de visitantes.
- [ ] 5.7 Incorporar chat web con tarjetas y enlace al detalle, aclaración de fechas y estados de carga, límite, vacío y error; verificar accesibilidad y navegación.

## 6. Verificación integrada del asistente

- [ ] 6.1 Verificar con servicios reales y un proveedor de IA controlado el recorrido público y autenticado, la búsqueda por ciudad y fechas y la exclusión de datos inventados.
- [ ] 6.2 Verificar fallos del proveedor, Eventos y almacenamiento de límites, además de la ausencia de datos privados en respuestas y logs.
- [ ] 6.3 Documentar el alcance final tras la comunicación docente: la Etapa III no se exige; colas, devoluciones, búsqueda avanzada completa y pruebas de carga quedan fuera de esta entrega.

## Workflow follow-up

- Validar y archivar el change después de completar la implementación y revisión.
