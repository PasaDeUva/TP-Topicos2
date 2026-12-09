# Tasks

## Organización para tres integrantes

Los tres verticales incluyen backend, su módulo de interfaz y las pruebas correspondientes. La asignación de cada vertical a una persona queda a definir por el equipo; asumir la base compartida no asigna automáticamente un vertical.

| Frente | Alcance y tareas | Integración |
|---|---|---|
| Base compartida | Responsable: integrante que asumió la base web. Navegación, sesión y proxy (`0.2`, `0.3`); los tres acuerdan contratos (`0.1`). | Integrar la base común antes de conectar las vistas; conservar el acceso, la cuenta y la administración existentes. |
| Vertical 1: Eventos | Catálogo y detalle web (`0.4`), catálogo descriptivo y cache (`1.1`–`1.4`), ubicación y búsqueda (`4.1`–`4.3`), y verificación de cache (`3.2`). | Publicar el contrato de catálogo y disponibilidad acordado en `0.1`; coordinar Redis y Compose con los demás frentes. |
| Vertical 2: Compras | Compra y compras propias en la web (`0.5`), preferencias y recomendaciones (`2.1`–`2.5`), y escenarios multiservicio (`3.1`). | Consumir el contrato de Eventos y coordinar los puntos compartidos de `compras-service` con el asistente. |
| Vertical 3: Asistente | Modelo local, límites, endpoint y chat (`5.1`–`5.7`); escenarios integrados del asistente (`6.1`, `6.2`). | Consumir los contratos de Eventos y recomendaciones; coordinar el montaje de rutas y los archivos comunes de Compras con el vertical 2. |
| Cierre conjunto | Los tres revisan integración, verificaciones multiservicio (`3.1`, `3.2`, `6.1`, `6.2`) y alcance final (`6.3`). | Completar la integración con servicios reales y proveedor controlado antes de archivar. |

### Dependencias y trabajo en paralelo

- Primero acordar `0.1` y preparar `0.2`–`0.3`; los verticales pueden comenzar diseño, pruebas y componentes aislados con respuestas simuladas mientras se integra la base.
- El vertical 2 puede desarrollar contra el contrato de Eventos simulado; la verificación real de recomendaciones requiere catálogo y disponibilidad del vertical 1.
- El vertical 3 puede avanzar con modelo local, fechas, cuota y UI simulada; la verificación real requiere las consultas de los verticales 1 y 2 y la ruta de detalle funcional.
- Redis, `compose.yaml`, el arnés E2E, la navegación y el montaje de rutas de Compras son puntos compartidos. Coordinar su responsable e integrar los cambios comunes de forma secuencial para evitar sobrescrituras; no publicar Redis en el host salvo que se necesite para desarrollo.
- Cada frente conserva sus pruebas y documentación. Los identificadores de las tareas existentes se mantienen; cada frente marca sus tareas al integrarlas y el cierre conjunto verifica los recorridos completos.

## 0. Base web e integración compartida

- [ ] 0.1 Acordar los detalles pendientes de los contratos de catálogo, preferencias, recomendaciones y conversación; publicar ejemplos y verificar que los tres verticales puedan desarrollar contra respuestas simuladas.
- [ ] 0.2 Preparar navegación por hash y sesión compartida con catálogo como inicio, preservando acceso y administración; verificar redirección de recorridos protegidos y regreso sin compra automática.
- [ ] 0.3 Configurar el proxy de desarrollo para Eventos, Compras y asistente en el mismo origen; verificar el enrutamiento sin romper Identity.
- [ ] 0.4 Incorporar vistas web funcionales de catálogo (`#catalogo`) y detalle (`#eventos/:id`) según `catalogo-eventos-web` (`CatalogView`, `EventDetailView`, `events.ts`); verificar navegación, filtros, fallback de imagen, datos de Eventos, consulta de disponibilidad y compatibilidad de sesión/admin existentes. Responsable: vertical 1.
- [ ] 0.5 Incorporar compra de una entrada y consulta de compras propias en la web; verificar selección general o numerada, sesión y generación de historial real. Responsable: vertical 2.

## 1. Catálogo descriptivo y cache

- [ ] 1.1 Exponer `GET /eventos/catalogo` en Eventos como representación descriptiva paginada (con `venue`, modalidades sin estados de asientos y orden determinista), antes de `/eventos/{evento_id}` y conservando los endpoints actuales; verificar sus campos y compatibilidad con pruebas de API.
- [ ] 1.2 Incorporar `redis:7-alpine` al entorno local (sin `depends_on` bloqueante y con `REDIS_URL` opcional) y configurar el cache-aside descriptivo por generación con TTL máximo de 60 segundos; probar aciertos, expiración y acceso directo a PostgreSQL ante fallos de Redis.
- [ ] 1.3 Invalidar la versión de cache al confirmar altas, ediciones o bajas en Eventos y validar versión/TTL atómicamente al publicar; probar invalidación exitosa, fallida y lecturas concurrentes que intenten repoblar datos anteriores.
- [ ] 1.4 Documentar configuración (`REDIS_URL`), fallback y límites del cache; verificar que inventario dinámico, asientos y datos personalizados no se guarden en el cache descriptivo compartido.

## 2. Preferencias y recomendaciones

- [ ] 2.1 Persistir preferencias por cuenta en Compras mediante migración y exponer consulta, edición y eliminación autenticadas; probar persistencia, autorización y aislamiento entre clientes.
- [ ] 2.2 Implementar el módulo de recomendaciones que consulte el catálogo y disponibilidad vigente de Eventos y el historial propio; probar la integración y el manejo de indisponibilidad.
- [ ] 2.3 Implementar y documentar un orden determinista por preferencias explícitas y por historial en ausencia de preferencias; probar coincidencias parciales, empates y atributos faltantes.
- [ ] 2.4 Mostrar próximos eventos disponibles por fecha a clientes sin preferencias ni historial; probar eventos pasados, inactivos, agotados y ausencia de resultados.
- [ ] 2.5 Incorporar a la interfaz web la edición de preferencias y visualización de recomendaciones; probar carga, modificación, eliminación, estado vacío y sesión inválida.

## 3. Verificación multiservicio

- [ ] 3.1 Extender la suite E2E para verificar preferencias, historial, cliente nuevo y aislamiento de cuentas con los servicios reales.
- [ ] 3.2 Verificar con Redis real en Compose las actualizaciones del catálogo, invalidación por escritura, el TTL y el fallback ante caída de Redis; ejecutar las pruebas relevantes de Eventos, Compras y frontend (`events-service`, `frontend/web-app` y `suite-e2e-backend`).

## 4. Ubicación y consulta del catálogo

- [ ] 4.1 Crear migración Alembic `0003` con `ciudad`, `provincia` e `imagen_url` (`http`/`https`, máx. 500 chars) opcional en base y exigir ubicación en altas nuevas (`POST /eventos`), preservando registros anteriores para lectura y `PUT`; actualizar en el mismo cambio `suite-e2e-backend`, `verify_compose.py` y pruebas de `events-service`.
- [ ] 4.2 Exponer búsqueda paginada en `GET /eventos/catalogo` por filtros parciales de `ciudad`, `provincia`, `fecha_desde` y `fecha_hasta` (Zona Argentina, máx. 365 días, `pagina`/`tamano` máx. 100); probar filtros, límites, páginas fuera de rango, `400` en parámetros inválidos, eventos inactivos y ubicación desconocida.
- [ ] 4.3 Incorporar `ciudad`, `provincia`, `venue` e `imagen_url` y claves con parámetros normalizados al cache por generación; verificar invalidación, representación sin stock y compatibilidad con las consultas existentes.

## 5. Asistente y control de uso

- [ ] 5.1 Evaluar variantes locales compatibles con Ollama con consultas en español y el hardware objetivo; documentar modelo, recursos, latencia y puesta en marcha antes de implementar el adaptador.
- [ ] 5.2 Documentar los detalles pendientes de respuestas, referencias de conversación, conservación de contadores y control de ráfagas; verificar los escenarios con el equipo.
- [ ] 5.3 Implementar el endpoint y adaptador del modelo con salida validada y consulta de catálogo; probar ausencia de resultados, salida inválida y fallos del modelo o Eventos.
- [ ] 5.4 Resolver fechas relativas con reloj y zona horaria definidos; probar lunes a jueves, viernes a domingo, cambio de mes y fecha explícita.
- [ ] 5.5 Implementar límites diarios atómicos y compartidos: tres consultas anónimas por IP y cookie de dispositivo y 30 configurables por cuenta, con reinicio a medianoche de Argentina; probar concurrencia, aclaraciones, errores, IP compartida y caída de Redis.
- [ ] 5.6 Integrar recomendaciones autenticadas sin exponer historial de otras cuentas; probar aislamiento, sesión inválida y consultas de visitantes.
- [ ] 5.7 Incorporar chat web con tarjetas y enlace al detalle, aclaración de fechas y estados de carga, límite, vacío y error; verificar accesibilidad y navegación.

## 6. Verificación integrada del asistente

- [ ] 6.1 Verificar con servicios reales y un proveedor de IA controlado el recorrido público y autenticado, la búsqueda por ciudad y fechas y la exclusión de datos inventados.
- [ ] 6.2 Verificar fallos del proveedor, Eventos y almacenamiento de límites, además de la ausencia de datos privados en respuestas y logs.
- [ ] 6.3 Documentar el alcance final tras la comunicación docente: la Etapa III no se exige; colas, devoluciones, búsqueda avanzada completa y pruebas de carga quedan fuera de esta entrega.

## Workflow follow-up

- Validar y archivar el change después de completar la implementación y revisión.
