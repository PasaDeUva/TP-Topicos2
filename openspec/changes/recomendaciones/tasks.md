# Tasks

## 0. Contratos y vistas web de Compras

- [ ] 0.1 Acordar los detalles pendientes de los contratos de preferencias y recomendaciones (`GET`, `PUT`, `DELETE /compras/preferencias` y `GET /compras/recomendaciones`) con ejemplos para desarrollar contra catálogo simulado.
- [ ] 0.2 Incorporar compra de una entrada y consulta de compras propias (`#mis-entradas`) en la web sobre la base compartida; verificar selección general o numerada, sesión y generación de historial real.

## 1. Preferencias y recomendaciones

- [ ] 1.1 Persistir preferencias por cuenta en Compras mediante migración y exponer consulta, edición y eliminación autenticadas; probar persistencia, autorización y aislamiento entre clientes.
- [ ] 1.2 Implementar el módulo de recomendaciones que consulte el catálogo y disponibilidad vigente de Eventos y el historial propio; probar la integración y el manejo de indisponibilidad.
- [ ] 1.3 Implementar y documentar un orden determinista por preferencias explícitas y por historial en ausencia de preferencias; probar coincidencias parciales, empates y atributos faltantes.
- [ ] 1.4 Mostrar próximos eventos disponibles por fecha a clientes sin preferencias ni historial; probar eventos pasados, inactivos, agotados y ausencia de resultados.
- [ ] 1.5 Incorporar a la interfaz web (`#preferencias`) la edición de preferencias y visualización de recomendaciones; probar carga, modificación, eliminación, estado vacío y sesión inválida.

## 2. Verificación multiservicio

- [ ] 2.1 Extender la suite E2E para verificar preferencias, historial, cliente nuevo y aislamiento de cuentas con los servicios reales (`events-service`, `compras-service` e Identity).

## Workflow follow-up

- Validar y archivar el change después de completar la implementación y revisión.
