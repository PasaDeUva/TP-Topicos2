# Design

## Context

Ver `proposal.md`. La aplicación en `frontend/web-app/src/App.tsx` ya gestiona autenticación, restauración/renovación de sesión, vista de cuenta (`AccountView`) y administración de organizadores (`OrganizerAdmin`), pero utiliza un `<header>` estático sin `<nav>`, sin enlaces por rol y sin `<footer>`.

## Goals / Non-Goals

**Goals:**
- Alinear el encabezado, el pie de página y la iconografía de inicio/secciones con `docs/mockups/index.html`.
- Derivar los enlaces de navegación y la etiqueta de cuenta a partir de la sesión y los roles activos devueltos por `GET /auth/me` sin agregar peticiones HTTP adicionales.
- Conservar intactos los flujos y pruebas existentes de acceso, cuenta y administración.

**Non-Goals:**
- Implementar las vistas de catálogo (`#catalogo`), detalle, compra, entradas, preferencias, organizador ni asistente conversacional.
- Modificar contratos de backend o agregar dependencias externas de íconos.

## Decisions

- **Propagación de cuenta desde `AccountView`:** `AccountView` ya consulta `GET /auth/me`; se agrega un callback opcional `onAccountChange` para informar los roles cargados a `App` y alimentar `Navbar` sin duplicar llamadas a Identity. Alternativa descartada: realizar un segundo `fetch` desde `App` o `Navbar`.
- **Íconos SVG inline:** Se utilizan íconos SVG livianos e inline con `aria-hidden="true"` junto a las etiquetas de navegación y la marca `T` de `Ticket+` para evitar dependencias nuevas y mantener accesibilidad.
- **Compatibilidad de enlace de acceso:** El botón de ingreso en la barra usa un elemento `<a>` (`href="#acceso"`) para diferenciarse semánticamente del botón `Ingresar` del formulario de login y respetar la navegación por hash del mockup.

## Risks / Trade-offs

- **Enlaces hacia vistas aún no implementadas (`#catalogo`, `#preferencias`, `#entradas`, `#organizador`):** → Al hacer clic, se actualiza el hash activo en la barra (`aria-current="page"`) sin romper la vista actual de acceso/cuenta hasta que se incorporen esas pantallas en cambios posteriores.
