# Design

## Context

`frontend/web-app` ya implementa autenticación web (`AccountView`, `OrganizerAdmin`), navegación por hash con `replaceState` (`src/session/routes.ts`, `src/App.tsx`), proxy en el mismo origen hacia `/eventos` (`vite.config.js`) y vistas públicas de catálogo y detalle (`src/features/catalog/`). El backend `events-service` ya expone `GET /eventos`, `GET /eventos/{id}`, `POST /eventos`, `PUT /eventos/{id}` y `DELETE /eventos/{id}` validando sesión vigente y rol `organizador: habilitado` vía header `Authorization: Bearer`. Ver [`proposal.md`](proposal.md).

## Goals / Non-Goals

**Goals:**
- Reemplazar el placeholder de `#organizador` por la vista real de gestión de eventos propios y agregar `#editar` / `#editar/:id`.
- Reutilizar el patrón de manejo de token (`token`, `account`, `onInvalidSession`) usado en `AccountView` / `OrganizerAdmin` y el cliente HTTP en `src/api/events.ts`.
- Validar en cliente todas las restricciones vigentes de `events-service` antes de enviar `POST` / `PUT` / consultas de catálogo sin modificar backend.
- Proteger `#organizador`, `#editar`, `#editar/:id` y `#admin` verificando el rol vigente de `account` y evitando bucles en el historial.

**Non-Goals:**
- Reactivación de eventos inactivos (`activo: false -> true`) en UI o API.
- Modificación o agregado de sectores/asientos dentro de modalidades `numerado` ya existentes al editar (solo permitido al agregar modalidades nuevas sin `id`).
- Cambios en `events-service`, `identity-service`, `compras-service` o archivos de Docker.

## Decisions

### 1. Cliente HTTP de gestión en `src/api/events.ts`
Se amplía `src/api/events.ts` reutilizando `eventsUrl` y un helper común de lectura/error (`EventsError(status, detail)`) para agregar `getEventos`, `createEvento`, `updateEvento` y `deleteEvento`. Las mutaciones (`POST`, `PUT`, `DELETE`) envían `Authorization: Bearer <token>` (y `Content-Type: application/json` en `POST`/`PUT`). Se descartó crear un módulo paralelo para no duplicar validación de `VITE_EVENTS_ORIGIN` ni extracción de `detail`.

### 2. Filtrado de eventos propios y confirmación inline en `#organizador`
Como `GET /eventos` retorna todos los eventos ordenados por `creado_en`, `OrganizerEventsView` filtra la respuesta por `evento.owner_id === account.account_id` sin tocar `events-service`. La baja lógica usa confirmación inline en la fila (`Confirmar baja` / `Cancelar`) para evitar `window.confirm` bloqueantes, permitir cancelación explícita y facilitar pruebas automatizadas; tras `200 OK` actualiza el ítem a `Inactivo` sin botón `Reactivar`.

### 3. Helpers puros y formulario en `src/features/organizer/`
- **Fecha con timezone:** `EventoIn` y `EventoUpdateIn` exigen `fecha` con offset timezone. `eventForm.ts` convierte `<input type="datetime-local">` a ISO 8601 con el offset local del navegador (`±HH:MM`) y realiza la conversión inversa al precargar `#editar/:id`.
- **Modalidades combinadas y parser de asientos:** El editor soporta agregar/quitar múltiples modalidades combinando `general` y `numerado`. Un helper puro (`parseSeatsExpression`) convierte `fila` (`1..10` chars) y entradas separadas por coma/punto y coma incluyendo rangos (`1, 2, 5-8`) en `AsientoInput[]`, rechazando vacíos, valores `< 1`, rangos invertidos/desproporcionados y duplicados.
- **Restricciones de edición (`PUT /eventos/{id}`) y unicidad de sectores:** Al editar una modalidad existente (`id` presente), su `tipo` queda bloqueado y en `numerado` existente se preservan sus sectores y asientos permitiendo editar nombre de modalidad y `precio` de sectores (acorde a `routers.editar_evento`), mientras que cualquier modalidad agregada sin `id` se envía completa. Como `routers.editar_evento` indexa sectores existentes por nombre (`{s.nombre: s}`), el editor rechaza nombres de sector repetidos dentro de una misma modalidad al crear/agregar (normalizados sin espacios extremos ni diferencia de mayúsculas/minúsculas) y, si un evento precargado ya presenta sectores duplicados dentro de una modalidad numerada existente, bloquea el guardado mostrando un aviso claro. Para eventos históricos sin `ciudad`/`provincia`, el formulario admite dejar ambos vacíos (`null`) o completar ambos juntos, bloqueando el envío si solo se informa uno o si se intenta vaciar la ubicación de un evento que ya la tenía.
- **Feedback post-guardado:** Al completar `POST` o `PUT`, `App.tsx` vuelve a `#organizador` (con `navigate` o estado transitorio en memoria) mostrando un aviso de éxito que se limpia al volver a editar o cerrar sesión.

### 4. Guards por rol y validación cliente de 365 días
- `routes.ts` modela `{ kind: "organizador" }` y `{ kind: "editar"; eventoId?: string }`, conservando `#organizador` activo en `Navbar.tsx` incluso cuando la ruta actual es `#editar` o `#editar/:id`.
- `App.tsx` consulta `getAccount` también en `#admin` cuando `account === null` y separa explícitamente los estados previos a confirmar el rol: mientras la consulta está en curso muestra `"Verificando permisos..."`; si `/auth/me` responde `401` invoca `invalidateSession()`; si falla por red o `5xx` (`503`), detiene la carga y muestra `"No se pudieron verificar los permisos"` con botón `Reintentar` (incrementando un contador de reintento), sin renderizar formularios de `#organizador`, `#editar`, `#editar/:id` ni administración en `#admin` hasta confirmar roles. Si la cuenta cargada no posee el rol habilitado/activo requerido, renderiza aviso explícito con enlaces a `#cuenta` y `#catalogo`.
- `CatalogView.tsx` calcula la diferencia UTC de fechas entre `Desde` y `Hasta` (`/ 86_400_000`): acepta `<= 365` días y bloquea `> 365` días antes de llamar a `getCatalogo`, coincidiendo con `(fecha_hasta - fecha_desde).days > 365` en `events-service`.

## Risks / Trade-offs

- **[Edición de modalidad numerada existente]** → El backend solo actualiza `precio` de sectores ya existentes por `nombre`; la UI lo explica en modo edición y habilita agregar una nueva modalidad sin `id` o eliminar una sin reservas (`409 Conflict` informado en pantalla sin perder el formulario).
- **[Filtrado de `GET /eventos` en cliente]** → Adecuado para el volumen académico actual; si escalara, puede agregarse `?mine=true` en `events-service` sin cambiar los componentes ni las rutas web.
