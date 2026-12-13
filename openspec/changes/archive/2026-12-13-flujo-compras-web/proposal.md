# Proposal

## Why

El cliente web (`frontend/web-app`) ya permite explorar eventos, consultar disponibilidad en vivo y seleccionar modalidad o asiento en `#eventos/:id`, pero bloquea el avance con el marcador `"Flujo de compra disponible próximamente"`. En paralelo, los mockups (`docs/mockups/`) definen el recorrido completo (`#detalle` → `#compra` → `#confirmacion` → `#entradas`) y `compras-service` ya expone `POST /compras`, `GET /compras` y `GET /compras/{id}`.

## What Changes

- Reemplazar el marcador deshabilitado en `#eventos/:id` por la validación de selección (exigir asiento en modalidad `numerado`, validar disponibilidad y rol `cliente` activo) y navegación hacia el resumen de compra (`#compra`).
- Implementar la vista de resumen y confirmación de compra (`#compra`) con detalle del evento, modalidad/asiento seleccionado, precio, clave de idempotencia (`Idempotency-Key`) por intento y manejo de errores `401`, `403`, `404`, `409` y `503`.
- Implementar la vista de confirmación (`#confirmacion/:id`) que muestra el comprobante de la compra registrada (`id`, `reserva_id`, evento, modalidad/asiento y estado) con acceso directo a `#entradas`.
- Reemplazar la vista placeholder `#entradas` (`#mis-entradas`) por el listado real de compras del cliente autenticado (`GET /compras`) enriquecido con datos del evento y enlace al detalle de cada compra (`#confirmacion/:id`).
- Agregar el cliente API `src/api/compras.ts` conectado a `/compras` (ya proxied en `vite.config.js`).
- **Fuera de alcance**: procesamiento real de pagos, compra de múltiples entradas por operación, devoluciones/cancelaciones desde la web y vistas de `#preferencias` (recomendaciones).

## Capabilities

### New Capabilities
- `flujo-compras-web`: Recorrido web completo de compra de entradas para clientes autenticados desde el detalle del evento hasta la confirmación y consulta en Mis entradas, integrado con `compras-service`.

### Modified Capabilities
<!-- Sin cambios en requerimientos de capacidades existentes. -->

## Impact

- **Frontend (`frontend/web-app`)**: `src/api/compras.ts` (nuevo), `src/session/routes.ts`, `src/App.tsx`, `src/features/catalog/EventDetailView.tsx`, nuevos componentes de compras (`src/features/purchases/`), `src/styles.css`, y pruebas unitarias/componentes en `tests/`.
- **Backend / Infraestructura**: Sin cambios requeridos; consume los endpoints existentes de `compras-service` (`POST /compras`, `GET /compras`, `GET /compras/{id}`) y `events-service` (`GET /eventos/{id}`) a través del proxy ya configurado en `vite.config.js`.
