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

## Workflow follow-up

- Validar y archivar el change después de completar la implementación y revisión.
