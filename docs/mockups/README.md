# Mockups navegables de Etapa I y Etapa II

Abrí [`index.html`](index.html) en un navegador para recorrer la propuesta completa. No requiere instalar dependencias ni iniciar servicios.

## Recorridos

- **Selector de rol (barra superior):** permite alternar entre *Visitante*, *Cliente*, *Organizador* y *Administrador*, adaptando la navegación y las vistas permitidas a cada perfil.
- **Cliente (Etapa I + `catalogo-cache`):** catálogo con filtros por ciudad, provincia y rango de fechas (máximo 1 año) → detalle con disponibilidad en vivo (cupo general y asientos disponibles/reservados/vendidos) → validación de sesión antes de comprar → resumen (con simulación de errores `409`/`503`) → confirmación → mis entradas.
- **Recomendaciones (`recomendaciones`):** edición de preferencias (texto, lugar, rango de fechas y modalidad), restablecimiento al criterio por historial y simulación de cliente nuevo sin historial.
- **Asistente (`asistente-conversacional`):** popup flotante en la esquina inferior derecha disponible en todas las pantallas, con aclaración de fechas sin costo extra, tarjetas al detalle, estado de carga y límite diario (3 para visitante, 30 autenticado).
- **Acceso y Cuenta:** inicio de sesión, registro y vista `#cuenta` (identificador, email, roles, solicitud de rol adicional y cierre de sesión).
- **Organizador:** listado de eventos (`Activo` / `Inactivo`, dar de baja/reactivar) y formulario de creación/edición con ciudad y provincia obligatorias, imagen por URL opcional y modalidades `general` o `numerado` (con precio por sector, fila y asientos).
- **Administración:** consulta de cuentas (`email` + `id`) y cambio de estado (`Habilitado`, `Pendiente`, `Deshabilitado`).

Las pantallas contienen datos ficticios y acciones simuladas: no se conectan a las API, no autentican, no guardan datos ni procesan pagos. La selección, los filtros, el contador del asistente y los cambios de estado duran solo mientras la página esté abierta.

Colas, devoluciones, pagos, compra por cantidad y búsqueda avanzada completa quedan fuera de esta entrega.
