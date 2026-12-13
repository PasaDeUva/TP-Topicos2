# Design

## Context

Ver `proposal.md` para la motivación y alcance. Actualmente `frontend/web-app` cuenta con:
- Proxy `/compras` configurado en `vite.config.js` hacia `compras-service:8000`.
- `EventDetailView.tsx` con carga en vivo de `GET /eventos/{id}` y `GET /eventos/{id}/modalidades/{m}/disponibilidad`, selección de modalidad y asiento (`numerado`), pero bloqueado con botón deshabilitado cuando hay sesión.
- `session/routes.ts` y `App.tsx` con manejo de rutas protegidas (`#compra` y `#entradas` hoy como placeholders genéricos) y verificación de permisos vía `account` (`GET /auth/me`).
- `compras-service` expone `POST /compras` (requiere `Idempotency-Key` y rol `cliente` activo; devuelve `CompraOut` con `id`, `cliente_id`, `evento_id`, `modalidad_id`, `reserva_id`, `asiento_id`, `estado`, `creado_en`), `GET /compras` y `GET /compras/{id}`.

## Goals / Non-Goals

**Goals:**
- Integrar el flujo completo `#eventos/:id` → `#compra` → `#confirmacion/:id` → `#entradas` sin romper la navegación protegida ni el flujo de retorno post-login existente.
- Garantizar idempotencia en memoria por intento de compra para que reintentos tras `503` o errores de red no dupliquen compras.
- Mantener la coherencia visual con los mockups (`docs/mockups/index.html` y `styles.css`).

**Non-Goals:**
- Persistencia en `localStorage`/`sessionStorage` de selecciones de compra entre recargas (en `#compra`, si se recarga sin selección en memoria, se guía al usuario a `#catalogo`; en `#confirmacion/:id` y `#entradas` sí se recarga desde `GET /compras`).
- Procesamiento de pagos, carrito multi-entrada o cancelación de compras.

## Decisions

1. **Cliente API dedicado (`src/api/compras.ts`)**:
   - Crear `ComprasError(status, detail)` y funciones `createCompra(token, payload, idempotencyKey)`, `listCompras(token, signal)` y `getCompra(token, compraId, signal)` usando rutas relativas `/compras` y `/compras/{id}` con `Authorization: Bearer ${token}`.
   - *Alternativa descartada*: colocar llamadas en `events.ts`; se separa para mantener límites claros por microservicio (`identity.ts`, `events.ts`, `compras.ts`).

2. **Estado de selección pendiente en `App.tsx`**:
   - Mantener `pendingPurchase: PendingPurchase | null` en `App.tsx` (evento, modalidad, sector/asiento opcional, precio formateado y una `idempotencyKey` generada con `crypto.randomUUID()` al iniciar el paso a `#compra`, con fallback determinístico/aleatorio si `crypto.randomUUID` no existiera en el entorno de test).
   - Al cambiar de selección en `#eventos/:id` y pulsar `Continuar con la compra`, se genera un nuevo `PendingPurchase` con su propia `idempotencyKey`. Si `POST /compras` falla con `503` o error de red, el usuario permanece en `#compra` y el reintento reutiliza la misma `idempotencyKey`. Si responde `401`, se invoca `onInvalidSession()`. Si responde `200`/`201`, se limpia `pendingPurchase`, se guarda opcionalmente la compra recién confirmada en memoria para render inmediato y se navega a `#confirmacion/${compra.id}`.
   - *Alternativa descartada*: serializar la selección en query/hash params; haría URLs frágiles y no resuelve la clave de idempotencia ni la validación de precios en vivo.

3. **Rutas tipadas en `routes.ts`**:
   - Reemplazar las variantes `section` para `#compra` y `#entradas` por variantes explícitas `{ kind: "compra" }`, `{ kind: "confirmacion"; compraId: string }` y `{ kind: "entradas" }` (manteniendo `#mis-entradas` como alias hacia `entradas`), todas marcadas como `protected: true` en `isProtectedRoute`.
   - Mantener `#preferencias` y `#asistente` sin cambios en `section`.

4. **Enriquecimiento de datos en `#entradas` y `#confirmacion/:id`**:
   - `compras-service` devuelve UUIDs (`evento_id`, `modalidad_id`, `asiento_id`) sin nombres ni fechas del evento. Para mostrar la tarjeta de compra como en los mockups, `#entradas` y `#confirmacion/:id` consultan `getEventoDetalle(evento_id)` (deduplicando por `evento_id` único en `#entradas` mediante `Promise.allSettled`).
   - Si `GET /eventos/{id}` falla para algún evento, la tarjeta igualmente se renderiza mostrando los identificadores de compra/reserva y un texto de respaldo legible en lugar de fallar toda la vista.

5. **Guardia de rol `cliente` activo consistente con `#organizador`/`#admin`**:
   - Reutilizar el patrón de `App.tsx` (`showRestoringState`, `accountFailed`, `checkingPermissions`, verificación de `roles.some(r => r.role === "cliente" && r.status === "activo")`) para `#compra`, `#confirmacion/:id` y `#entradas`.
   - En `#eventos/:id`, si la sesión está activa pero la cuenta no tiene rol `cliente` activo, deshabilitar o mostrar aviso claro al intentar continuar en lugar de fallar recién en `POST /compras`.

## Risks / Trade-offs

- [N+1 consultas a `events-service` desde `#entradas` si un cliente tiene muchos eventos distintos] → Deduplicar `evento_id` únicos y consultar en paralelo con `Promise.allSettled`; para el alcance académico es suficiente y evita cambios en `compras-service`.
- [Recarga de página en `#compra` pierde la selección en memoria] → Se maneja explícitamente mostrando un estado guiado con enlace a `#catalogo`, evitando compras accidentales con datos incompletos.
