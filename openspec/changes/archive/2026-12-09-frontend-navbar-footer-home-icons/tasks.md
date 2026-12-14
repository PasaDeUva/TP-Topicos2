# Tasks

## 1. Componentes de navegación y pie de página

- [x] 1.1 Crear `frontend/web-app/src/components/Navbar.tsx` con la marca e ícono de inicio (`Ticket+` → `#catalogo`), íconos SVG de sección, enlaces filtrados por rol activo (`Eventos`, `Recomendados`, `Mis entradas`, `Mis eventos`, `Administración`) y enlace/píldora de cuenta (`Ingresar` o `<Rol> · Cuenta`), verificando con pruebas unitarias en `navigation.test.tsx`.
- [x] 1.2 Crear `frontend/web-app/src/components/Footer.tsx` con la marca/ícono hacia `#catalogo` y el texto del mockup (`Eventos y entradas en un solo lugar.`), verificando su renderizado y enlace en `navigation.test.tsx`.

## 2. Integración en el shell web y estilos

- [x] 2.1 Conectar `Navbar`, `Footer`, el estado de cuenta (`onAccountChange` en `AccountView.tsx`) y la escucha de `hashchange` en `App.tsx`, preservando los flujos de acceso, cuenta y administración; verificar que todas las pruebas de `access.test.tsx`, `account.test.tsx` y `sessionApp.test.tsx` sigan pasando.
- [x] 2.2 Actualizar `frontend/web-app/src/styles.css` para el layout flex vertical de `.app-shell`, estilos de `.app-header`, `.header-nav`, `.account-pill`, `.app-footer` y adaptación móvil, verificando con `npm run lint` y `npm run build`.
