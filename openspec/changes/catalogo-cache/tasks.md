# Tasks

## 0. Base web e integración compartida

- [x] 0.1 Acordar los detalles pendientes del contrato de catálogo y disponibilidad; publicar ejemplos para habilitar desarrollo paralelo de los demás frentes.
- [ ] 0.2 Preparar navegación por hash y sesión compartida con catálogo como inicio, preservando acceso y administración; verificar redirección de recorridos protegidos y regreso sin compra automática.
- [ ] 0.3 Configurar el proxy de desarrollo para Eventos, Compras y asistente en el mismo origen; verificar el enrutamiento sin romper Identity.
- [ ] 0.4 Incorporar vistas web funcionales de catálogo y detalle; verificar navegación, datos de Eventos y consulta de disponibilidad.

## 1. Catálogo descriptivo y cache

- [x] 1.1 Exponer en Eventos una representación descriptiva sin estados de asientos, conservando los endpoints actuales; verificar sus campos y compatibilidad con pruebas de API.
- [x] 1.2 Incorporar Redis al entorno local y configurar el cache-aside descriptivo con TTL máximo de 60 segundos; probar aciertos, expiración y acceso a la fuente ante fallos.
- [x] 1.3 Invalidar el cache al crear, editar o dar de baja eventos; probar invalidación exitosa, fallida y lecturas concurrentes que intenten repoblar datos anteriores.
- [x] 1.4 Documentar configuración, fallback y límites del cache; verificar que el inventario dinámico no se guarde en el cache descriptivo compartido.

## 2. Ubicación y consulta del catálogo

- [x] 2.1 Migrar ciudad, provincia e imagen opcional para eventos y exigir ubicación en altas nuevas, preservando registros anteriores; actualizar clientes y probar alta, edición y compatibilidad de consulta.
- [x] 2.2 Exponer búsqueda paginada por ciudad, provincia y rango temporal (`GET /eventos/catalogo`); probar filtros, límites, eventos inactivos y ubicación desconocida.
- [x] 2.3 Incorporar los campos descriptivos al cache y verificar invalidación, representación sin stock y compatibilidad con las consultas existentes.

## 3. Verificación con Redis real

- [x] 3.1 Verificar con Redis real las actualizaciones del catálogo, el TTL y el fallback ante caída; ejecutar las pruebas relevantes de Eventos y frontend.

## Workflow follow-up

- Validar y archivar el change después de completar la implementación y revisión.
