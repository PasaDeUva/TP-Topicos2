# Mockups navegables de Etapa I y Etapa II

Abrí [`index.html`](index.html) en un navegador para recorrer la propuesta completa. No requiere instalar dependencias ni iniciar servicios.

## Recorridos

- **Cliente (Etapa I + `catalogo-cache`):** catálogo con filtros por ciudad, provincia y rango de fechas + paginación → detalle con ubicación estructurada → entrada general o asiento numerado → resumen → confirmación → mis entradas.
- **Recomendaciones (`recomendaciones`):** edición de preferencias (texto, lugar, rango de fechas y modalidad), restablecimiento al criterio por historial y listado ordenado de eventos recomendados con disponibilidad verificada.
- **Asistente (`asistente-conversacional`):** conversación interactiva simulada con aclaración de fechas (sin consumir cuota extra), tarjetas de evento al detalle y control de límite diario de visitante (3 consultas, con aviso de inicio de sesión para ampliar a 30).
- **Acceso:** inicio de sesión y registro de cliente u organizador.
- **Organizador:** listado de eventos y formulario de creación con ciudad y provincia obligatorias, imagen por URL opcional y modalidades general o numerada.
- **Administración:** consulta y cambio de estado de organizadores.

Las pantallas contienen datos ficticios y acciones simuladas: no se conectan a las API, no autentican, no guardan datos ni procesan pagos. La selección, los filtros, el contador del asistente y los cambios de estado duran solo mientras la página esté abierta. Todas las tarjetas del catálogo llevan al mismo detalle de ejemplo.

Colas, devoluciones, pagos, compra por cantidad y búsqueda avanzada completa quedan fuera de esta entrega.
