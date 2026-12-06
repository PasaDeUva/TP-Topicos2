# Design

## Context

Ver `proposal.md` y las especificaciones del cambio. El catálogo actual incluye estados de asientos; `GET /compras` protege el historial con la sesión y el rol del cliente. Redis todavía no forma parte de Compose.

## Goals / Non-Goals

**Goals:**
- Integrar preferencias, historial y catálogo manteniendo el aislamiento por cuenta.
- Separar información descriptiva compartida de la disponibilidad dinámica.
- Mantener el catálogo operativo ante indisponibilidad del cache.

**Non-Goals:**
- Introducir un servicio de recomendaciones separado, un motor externo o aprendizaje automático.
- Usar datos cacheados para decidir reservas, compras o permisos.
- Incorporar colas de venta, devoluciones o búsqueda avanzada de Etapa III.

## Decisions

### Recomendaciones y preferencias en Compras

El módulo separado en `compras-service` gestiona preferencias persistidas por cuenta y consulta el historial propio y el catálogo de Eventos, conforme al [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md). Las operaciones de preferencias y recomendaciones reutilizan la verificación vigente de sesión y rol cliente; no aceptan un identificador ajeno como autoridad. La eliminación de preferencias restablece el criterio por historial.

Las preferencias explícitas ordenan por coincidencias en texto, lugar, fecha y modalidad, sin convertirlas en filtros obligatorios. Si no existen, se usan atributos de eventos del historial; sin historial, se muestran próximos eventos disponibles. Se utilizará un orden determinista ante empates. El detalle de normalización y puntuación debe ser documentado y probado al implementar, sin atribuir al historial información que no contiene.

### Catálogo descriptivo y disponibilidad

Eventos provee una representación descriptiva pública separada de la respuesta actual que contiene estados de asientos. Compras consume esa representación para recomendar y consulta disponibilidad vigente en Eventos para comprobar los candidatos que se presentarán como disponibles. El catálogo descriptivo no constituye una garantía de stock: la reserva sigue siendo la operación autoritativa.

### Cache-aside en Eventos

El [ADR-0015](../../../docs/adr/0015-cache-catalogo-redis.md) establece Redis compartido, TTL máximo de 60 segundos e invalidación después de confirmar creaciones, ediciones y bajas. La lectura en fallo de cache consulta directamente PostgreSQL; Redis no es fuente de verdad.

La implementación debe evitar que una lectura iniciada antes de una escritura confirmada vuelva a publicar en cache datos antiguos después de una invalidación exitosa. Una estrategia posible es validar de forma atómica una versión de generación al publicar. Si Redis o la invalidación fallan, el TTL debe acotar la antigüedad desde la lectura original, sin renovar entradas obsoletas por carreras. La implementación debe comprobar estos límites con pruebas concurrentes.

### Alternativas

Un servicio independiente de recomendaciones facilita evolución separada, pero agrega despliegue e integración para el alcance actual. El cache local evita Redis, pero no comparte invalidación entre instancias. Ambas alternativas se detallan en los ADR vinculados.

## Risks / Trade-offs

- **[Historial escaso o atributos insuficientes]** → Usar el caso inicial de próximos eventos cuando no exista historial; probar coincidencias parciales y resultados vacíos.
- **[Consulta de disponibilidad por candidato]** → Evitar llamadas innecesarias y medir el costo; nunca tratar el cache descriptivo como stock vigente.
- **[Redis inaccesible o invalidación concurrente]** → Acceder a la fuente ante fallo, usar expiración acotada y probar carreras de lectura/escritura.
- **[Datos privados en un cache compartido]** → Mantener preferencias, historial y recomendaciones personalizadas fuera del cache público.

## Migration Plan

1. Incorporar Redis y configuración opcional con fallback, junto con la representación descriptiva, sin romper endpoints existentes.
2. Migrar la persistencia de preferencias en Compras e introducir endpoints y presentación de recomendaciones.
3. Verificar aislamiento, frescura, carreras, caída de Redis e integración multiservicio. Para revertir, desactivar el uso de Redis y retirar las nuevas rutas; conservar los datos de preferencias hasta decidir su migración o eliminación.
