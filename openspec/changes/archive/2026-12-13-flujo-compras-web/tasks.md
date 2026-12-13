# Tasks

## 1. Cliente API de Compras y enrutamiento

- [x] 1.1 Crear `frontend/web-app/src/api/compras.ts` con tipos (`CompraIn`, `CompraOut`), `ComprasError` y funciones `createCompra`, `listCompras` y `getCompra` usando `/compras` y `Idempotency-Key`, y verificar con pruebas unitarias en `tests/compras.test.ts` (cabeceras, serialización y errores `401`/`403`/`404`/`409`/`503`).
- [x] 1.2 Actualizar `frontend/web-app/src/session/routes.ts` para tipar las rutas protegidas `compra`, `confirmacion` (`#confirmacion/:id`) y `entradas` (`#entradas` / `#mis-entradas`) y verificar en `tests/navigation.test.tsx` el parseo, `canonicalHash` y `isProtectedRoute`.

## 2. Continuación desde el detalle del evento (`#eventos/:id`)

- [x] 2.1 Reemplazar el botón placeholder en `frontend/web-app/src/features/catalog/EventDetailView.tsx` por `Continuar con la compra` cuando haya sesión con rol `cliente` activo, validando selección de asiento en modalidad `numerado` (`Elegí un asiento para continuar.` con `role="alert"` y foco) y disponibilidad, y mostrando aviso claro cuando la cuenta autenticada no tenga rol `cliente` activo.
- [x] 2.2 Agregar pruebas de componente en `tests/catalog.test.tsx` que verifiquen el avance a `#compra` en modalidad `general` y `numerado`, el error al omitir asiento y el comportamiento sin rol `cliente` activo.

## 3. Resumen, confirmación y comprobante (`#compra` y `#confirmacion/:id`)

- [x] 3.1 Crear `frontend/web-app/src/features/purchases/CheckoutView.tsx` con el resumen de evento/modalidad/asiento/precio, manejo de estado sin selección previa hacia `#catalogo`, envío de `POST /compras` reutilizando la `Idempotency-Key` ante errores `503`/red y manejo diferenciado de `409` y `401`.
- [x] 3.2 Crear `frontend/web-app/src/features/purchases/ConfirmationView.tsx` para `#confirmacion/:id` mostrando el comprobante de la compra (`id`, `reserva_id`, evento, modalidad/asiento, estado) con carga desde `GET /compras/{id}` y `GET /eventos/{evento_id}` al recargar, estado `404` y enlace a `#entradas`.
- [x] 3.3 Integrar `CheckoutView` y `ConfirmationView` en `frontend/web-app/src/App.tsx` (incluyendo estado `pendingPurchase` en memoria, guardia de rol `cliente` activo y limpieza al confirmar o cerrar sesión) y verificar el flujo completo con pruebas en `tests/purchases.test.tsx`.

## 4. Historial en Mis entradas (`#entradas`) y estilos

- [x] 4.1 Crear `frontend/web-app/src/features/purchases/MyTicketsView.tsx` para `#entradas` consultando `GET /compras` y enriqueciendo cada compra con `GET /eventos/{evento_id}` deduplicado, con estados de carga, vacío, error con `Reintentar`, `401` y enlace `Ver detalle` hacia `#confirmacion/:id`.
- [x] 4.2 Integrar `MyTicketsView` en `frontend/web-app/src/App.tsx` bajo guardia de rol `cliente` activo y añadir los estilos de resumen, ticket de confirmación y tarjetas de compra en `frontend/web-app/src/styles.css` alineados con `docs/mockups/styles.css`, verificando con pruebas en `tests/purchases.test.tsx`.

## 5. Verificación integral del frontend

- [x] 5.1 Ejecutar `npm test`, `npm run lint` y `npm run build` dentro de `frontend/web-app` y verificar que todas las pruebas, lint y compilación TypeScript/Vite pasen sin errores.
