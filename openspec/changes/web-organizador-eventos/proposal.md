# Proposal

## Why

El cliente web (`frontend/web-app`) ya cuenta con el catálogo público (`#catalogo`), detalle de eventos (`#eventos/:id`) y el enlace `Mis eventos` (`#organizador`) en la barra de navegación, pero la sección de organización es todavía un placeholder sin ruta `#editar` ni integración con las operaciones de creación, edición y baja lógica disponibles en `events-service`.

## What Changes

- Implementar la vista `#organizador` (*Mis eventos*) para listar los eventos del organizador autenticado (`owner_id` coincidente con `account_id`), visualizar su estado (`Activo` / `Inactivo`) y ejecutar bajas lógicas (`DELETE /eventos/{id}`).
- Implementar las vistas `#editar` (alta vía `POST /eventos`) y `#editar/:id` (edición vía `PUT /eventos/{id}`) con soporte para ubicación estructurada (`ciudad`, `provincia`), `imagen_url` opcional y combinación dinámica de modalidades `general` y `numerado` (sectores, precio, fila y asientos), respetando las restricciones actuales del backend.
- Incorporar validación explícita de rol en rutas protegidas por perfil (`#organizador`, `#editar`, `#editar/:id` y `#admin`) para no exponer acciones operativas a cuentas sin rol habilitado o activo.
- Agregar validación en el navegador para rangos de fecha mayores a 365 días en `#catalogo` antes de consultar el backend.
- **Fuera de alcance:** no se modifica `events-service`, no se agrega botón ni endpoint de reactivación de eventos inactivos, ni se extiende `PUT /eventos/{id}` para modificar sectores o asientos existentes en modalidades numeradas ya creadas.

## Capabilities

### New Capabilities

- `gestion-eventos-web`: listado de eventos propios del organizador, alta, edición y baja lógica desde el cliente web, junto con validación de rango de búsqueda en catálogo.

### Modified Capabilities

- `navegacion-shell-web`: soporte para rutas `#editar` / `#editar/:id` y protección explícita por rol activo/habilitado en las pantallas administrativas y de organización.

## Impact

- Código afectado exclusivamente en `frontend/web-app`: `src/api/events.ts`, `src/session/routes.ts`, `src/App.tsx`, `src/features/organizer/`, `src/features/catalog/CatalogView.tsx`, `src/styles.css` y `tests/`.
- No requiere cambios en `backend/events-service`, `backend/identity-service`, `backend/compras-service` ni `compose.yaml`.
