# Tasks

## 1. Cliente HTTP, rutas, guards de rol y validación en catálogo

- [ ] 1.1 Ampliar `src/api/events.ts` con tipos de entrada (`EventoInput`, `EventoUpdateInput`, `ModalidadInput`, `SectorInput`, `AsientoInput`) y funciones `getEventos`, `createEvento`, `updateEvento` y `deleteEvento` enviando `Authorization: Bearer` cuando corresponde; verificar en `tests/events.test.ts` cabeceras, cuerpo y propagación de `EventsError` (`400`, `401`, `403`, `404`, `409`, `503`).
- [ ] 1.2 Actualizar `src/session/routes.ts`, `src/components/Navbar.tsx` y `src/App.tsx` para soportar `#organizador`, `#editar` y `#editar/:id` como rutas protegidas (manteniendo `Mis eventos` activo en `#editar*`), distinguir `"Verificando permisos..."` de error en `/auth/me` con acción `Reintentar` (sin carga indefinida ni exposición de formularios) y bloquear cuentas sin rol habilitado/activo en `#organizador`, `#editar` y `#admin`; verificar redirecciones, historial, fallo de `/auth/me` en `#editar` y `#admin`, y bloqueos por rol en `tests/navigation.test.tsx` y `tests/organizer.test.tsx`.
- [ ] 1.3 Incorporar en `src/features/catalog/CatalogView.tsx` validación cliente para rangos mayores a 365 días calendario manteniendo válido el límite exacto de 365 días; verificar en `tests/catalog.test.tsx` ambos casos y que el rechazo cliente no invoca `fetch`.

## 2. Panel de organizador y editor de eventos

- [ ] 2.1 Implementar helpers puros en `src/features/organizer/eventForm.ts` para conversión `datetime-local` ↔ ISO 8601 con offset, `parseSeatsExpression` sin duplicados/rangos inválidos, unicidad de nombres de sector por modalidad (y detección de duplicados heredados), construcción de payload de alta/edición (ubicación histórica pareada y modalidades existentes vs. nuevas) y validación previa al envío; verificar casos válidos e inválidos con tests unitarios en `tests/organizer.test.tsx`.
- [ ] 2.2 Implementar `src/features/organizer/OrganizerEventsView.tsx` (`#organizador`) filtrando por `owner_id`, mostrando estado vacío, activos/inactivos, ubicación o indicación histórica, confirmación inline (aceptar y cancelar) para `DELETE /eventos/{id}` sin botón de reactivación, manejo de `401`/`403`/`404`/`503` y reintento; verificar todos los escenarios en `tests/organizer.test.tsx`.
- [ ] 2.3 Implementar `src/features/organizer/EventEditorView.tsx` (`#editar` y `#editar/:id`) para alta y edición combinando modalidades `general` y `numerado`, rechazo de nombres de sector repetidos al crear/agregar y bloqueo de guardado con aviso claro si un evento existente precargado tiene sectores duplicados, precarga por `GET /eventos/{id}`, bloqueo ante evento ajeno/`404`, manejo de `400`/`401`/`403`/`409`/`503` preservando el borrador, estilos responsive en `src/styles.css` y actualización de `frontend/web-app/README.md`; verificar todo el flujo UI en `tests/organizer.test.tsx`.

## 3. Verificación integral del cliente y entorno Compose

- [ ] 3.1 Ejecutar `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` en `frontend/web-app`, validar `npx openspec validate web-organizador-eventos --strict` y verificar creación, edición y baja lógica de un evento en vivo a través del proxy Vite en Docker Compose (`GET /eventos`, `POST /eventos`, `PUT /eventos/{id}`, `DELETE /eventos/{id}` y `GET /eventos/catalogo`).

## Workflow follow-up

- Archivar el change `web-organizador-eventos` tras completar implementación, revisión y merge del PR correspondiente.
