# Design

## Context

Ver `proposal.md` y las especificaciones del cambio. El catálogo actual incluye estados de asientos; `GET /compras` protege el historial con la sesión y el rol del cliente. Redis todavía no forma parte de Compose.

## Goals / Non-Goals

**Goals:**
- Integrar preferencias, historial y catálogo manteniendo el aislamiento por cuenta.
- Separar información descriptiva compartida de la disponibilidad dinámica.
- Mantener el catálogo operativo ante indisponibilidad del cache.
- Permitir consultas conversacionales públicas basadas en el catálogo y personalización autenticada.

**Non-Goals:**
- Comprometer un proveedor, modelo o despliegue de IA antes de evaluar opciones.
- Usar datos cacheados para decidir reservas, compras o permisos.
- Incorporar colas de venta, devoluciones o búsqueda avanzada completa; la consulta por ciudad y fecha es parte de este cambio.

## Decisions

### Recomendaciones y preferencias en Compras

El módulo separado en `compras-service` gestiona preferencias persistidas por cuenta y consulta el historial propio y el catálogo de Eventos, conforme al [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md). Las operaciones de preferencias y recomendaciones reutilizan la verificación vigente de sesión y rol cliente; no aceptan un identificador ajeno como autoridad. La eliminación de preferencias restablece el criterio por historial.

Las preferencias explícitas ordenan por coincidencias en texto, lugar, fecha y modalidad, sin convertirlas en filtros obligatorios. Si no existen, se usan atributos de eventos del historial; sin historial, se muestran próximos eventos disponibles. Se utilizará un orden determinista ante empates. El detalle de normalización y puntuación debe ser documentado y probado al implementar, sin atribuir al historial información que no contiene.

### Catálogo descriptivo y disponibilidad

Eventos provee una representación descriptiva pública separada de la respuesta actual que contiene estados de asientos. Compras consume esa representación para recomendar y consulta disponibilidad vigente en Eventos para comprobar los candidatos que se presentarán como disponibles. El catálogo descriptivo no constituye una garantía de stock: la reserva sigue siendo la operación autoritativa.

Eventos incorporará ciudad y provincia diferenciadas, junto con imagen opcional, al catálogo descriptivo. Los eventos previos sin esos datos continuarán consultables, pero no serán coincidencias verificadas al filtrar por ciudad. La búsqueda paginada y acotada por ubicación y fecha se ejecutará en Eventos, sin cargar el catálogo completo en el modelo. Los detalles del contrato y la migración deben preservar compatibilidad con clientes existentes.

### Asistente conversacional

El asistente recibirá mensajes desde la web y utilizará el modelo para interpretar intención y criterios en un formato estructurado validado por el backend. La aplicación resolverá fechas y consultará Eventos con criterios validados; las tarjetas y enlaces se construirán con datos del catálogo, no con identificadores o hechos inventados por el modelo. El detalle consultará inventario vigente; si el chat no verifica stock, hablará de eventos encontrados, no de entradas disponibles. Véase [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).

Para «próximo fin de semana», lunes a jueves se usa el viernes a domingo inmediatamente siguiente; viernes a domingo se solicita elegir entre fin de semana en curso y siguiente. La aplicación, no el modelo, calculará rangos con una zona horaria definida y un reloj controlable en pruebas. El servicio de asistente y el proveedor/modelo aún deben seleccionarse tras evaluar una opción local y otra externa con consultas en español y el hardware disponible.

### Acceso y límites del chat

Los visitantes pueden buscar sin acceder al historial. Las recomendaciones personalizadas requieren identidad de cliente validada y solo utilizan datos propios. Las consultas anónimas se limitan en servidor a tres por 24 horas mediante controles por IP y dispositivo, evaluados de forma atómica y compartida entre instancias; al alcanzar cualquiera de los límites se pide iniciar sesión. La identificación de dispositivo no garantiza identidad y una IP puede representar a varias personas. La extracción de IP solo confiará en proxies configurados; el identificador no almacenará datos sensibles en claro.

El detalle de inicio de ventana, respuestas contabilizadas, conservación de contadores y límites para usuarios autenticados debe acordarse antes de implementarlos. Los fallos del modelo, del catálogo o del control de límites se informarán sin inventar eventos ni prometer disponibilidad. La conversación tendrá límites de tamaño y tiempo, y no se enviarán credenciales al proveedor.

### Cache-aside en Eventos

El [ADR-0017](../../../docs/adr/0017-cache-catalogo-redis.md) establece Redis compartido, TTL máximo de 60 segundos e invalidación después de confirmar creaciones, ediciones y bajas. La lectura en fallo de cache consulta directamente PostgreSQL; Redis no es fuente de verdad.

La implementación debe evitar que una lectura iniciada antes de una escritura confirmada vuelva a publicar en cache datos antiguos después de una invalidación exitosa. Una estrategia posible es validar de forma atómica una versión de generación al publicar. Si Redis o la invalidación fallan, el TTL debe acotar la antigüedad desde la lectura original, sin renovar entradas obsoletas por carreras. La implementación debe comprobar estos límites con pruebas concurrentes.

### Alternativas

Un servicio independiente de recomendaciones facilita evolución separada, pero agrega despliegue e integración para el alcance actual. El cache local evita Redis, pero no comparte invalidación entre instancias. Ambas alternativas se detallan en los ADR vinculados.

## Risks / Trade-offs

- **[Historial escaso o atributos insuficientes]** → Usar el caso inicial de próximos eventos cuando no exista historial; probar coincidencias parciales y resultados vacíos.
- **[Consulta de disponibilidad por candidato]** → Evitar llamadas innecesarias y medir el costo; nunca tratar el cache descriptivo como stock vigente.
- **[Redis inaccesible o invalidación concurrente]** → Acceder a la fuente ante fallo, usar expiración acotada y probar carreras de lectura/escritura.
- **[Datos privados en un cache compartido]** → Mantener preferencias, historial y recomendaciones personalizadas fuera del cache público.
- **[IP compartida o dispositivo reiniciado]** → Informar el límite y permitir inicio de sesión; no tratar estos identificadores como identidad confiable.
- **[Modelo inaccesible o salida incorrecta]** → Validar el resultado, acotar tiempos y devolver errores claros sin inventar eventos.

## Migration Plan

1. Incorporar Redis y configuración opcional con fallback, junto con la representación descriptiva, sin romper endpoints existentes.
2. Migrar la persistencia de preferencias en Compras e introducir endpoints y presentación de recomendaciones.
3. Verificar aislamiento, frescura, carreras, caída de Redis e integración multiservicio. Para revertir, desactivar el uso de Redis y retirar las nuevas rutas; conservar los datos de preferencias hasta decidir su migración o eliminación.
4. Incorporar ubicación y consulta paginada, el asistente y su interfaz; verificar límites, fechas, aislamiento y comportamiento ante fallos antes de habilitarlo.
