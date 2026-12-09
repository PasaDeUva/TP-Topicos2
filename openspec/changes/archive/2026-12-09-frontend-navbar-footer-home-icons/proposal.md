# Proposal

## Why

La aplicación web actual (`frontend/web-app`) solo muestra un encabezado estático (`Ticket+` y `Acceso y cuenta`) sin barra de navegación por roles, sin pie de página global y sin iconografía de navegación/inicio. Para alinear el shell de la aplicación con los mockups de Etapa II en `docs/mockups/index.html`, se requiere incorporar la barra de navegación, el footer y los íconos de inicio y secciones manteniendo intacto el flujo de acceso, cuenta y administración.

## What Changes

- Incorporar una barra de navegación superior (`Navbar`) con el logotipo/ícono de inicio (`Ticket+` hacia `#catalogo`), enlaces filtrados por rol activo (`Eventos`, `Recomendados`, `Mis entradas`, `Mis eventos`, `Administración`) con sus íconos correspondientes, y el acceso/píldora de cuenta (`Ingresar ↗` o `<Rol> · Cuenta ↗` hacia `#acceso` o `#cuenta`).
- Incorporar un pie de página global (`Footer`) con el logotipo/ícono de inicio (`Ticket+` hacia `#catalogo`) y el texto descriptivo del mockup.
- Mantener la compatibilidad con los flujos existentes de inicio de sesión, registro, vista de cuenta y administración de organizadores sin implementar aún las pantallas de catálogo, compra, preferencias, eventos ni asistente.

## Capabilities

### New Capabilities

- `navegacion-shell-web`: Barra de navegación adaptada por rol, pie de página global e íconos de inicio y navegación en el cliente web.

### Modified Capabilities

<!-- Ninguna capacidad existente cambia sus requisitos de backend o autenticación. -->

## Impact

- `frontend/web-app/src/`: componentes `Navbar`, `Footer`, integración en `App` y `AccountView`, y estilos en `styles.css`.
- `frontend/web-app/tests/`: pruebas unitarias de renderizado y visibilidad de enlaces según estado de sesión y roles activos.
