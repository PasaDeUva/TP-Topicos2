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
- Fijar una variante de modelo o garantizar su rendimiento antes de evaluarla en el equipo de presentación.
- Usar datos cacheados para decidir reservas, compras o permisos.
- Incorporar colas de venta, devoluciones o búsqueda avanzada completa; la consulta por ciudad y fecha es parte de este cambio.

## Decisions

### Recomendaciones y preferencias en Compras

El módulo separado en `compras-service` gestiona preferencias persistidas por cuenta y consulta el historial propio y el catálogo de Eventos, conforme al [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md). Las operaciones de preferencias y recomendaciones reutilizan la verificación vigente de sesión y rol cliente; no aceptan un identificador ajeno como autoridad. La eliminación de preferencias restablece el criterio por historial.

Las preferencias explícitas opcionales son `texto`, `lugar`, `fecha_desde`, `fecha_hasta` y `tipo_modalidad` (`general` o `numerado`). El rango incluye ambos días; extremos iguales indican un día. Se asigna un punto por criterio coincidente sin excluir coincidencias parciales. Si no hay preferencias, se suma un punto por ciudad presente en compras anteriores y otro por modalidad ya comprada; si no hay señales históricas, se usan próximos eventos disponibles. Los empates se resuelven por fecha próxima y luego identificador. La normalización de texto y lugar se documentará y probará al implementar.

El contrato inicial propone `GET`, `PUT` y `DELETE /compras/preferencias` y `GET /compras/recomendaciones`, con identidad obtenida de la sesión. Las rutas estáticas deben resolverse antes de la ruta existente `/compras/{compra_id}`. Los detalles de representación de campos ausentes y del listado ordenado de recomendaciones quedan pendientes de definición antes de implementar en paralelo.

### Catálogo descriptivo y disponibilidad

Eventos provee una representación descriptiva pública separada de la respuesta actual que contiene estados de asientos. Compras consume esa representación para recomendar y consulta disponibilidad vigente en Eventos para comprobar los candidatos que se presentarán como disponibles. El catálogo descriptivo no constituye una garantía de stock: la reserva sigue siendo la operación autoritativa.

Eventos incorporará ciudad y provincia diferenciadas, obligatorias al crear eventos nuevos, y URL de imagen opcional; la UI mostrará una alternativa visual si falta o falla la imagen. Los eventos previos sin ubicación continuarán consultables y editables, pero no serán coincidencias verificadas al filtrar por ciudad. La obligación de ubicación cambia el contrato de creación: se actualizarán sus clientes y pruebas, preservando las consultas existentes.

`GET /eventos/catalogo` ofrecerá filtros opcionales por ciudad, provincia y rango de fechas y devolverá `eventos`, `pagina` y `total_paginas`. Cada evento incluirá `id`, `nombre`, `descripcion` opcional, `fecha`, `ciudad`, `provincia`, `lugar`, `imagen_url` opcional y modalidades (`id`, `nombre`, `tipo`), sin cupos ni estados de asientos. La página tendrá 20 resultados por defecto y como máximo 100; un intervalo no excederá un año, incluirá ambos días y se interpretará en la zona de Argentina. La ruta estática debe preceder a `/eventos/{evento_id}`. Los nombres concretos de parámetros, validación de filtros parciales y tratamiento de páginas inexistentes se cerrarán antes de implementar en paralelo.

### Asistente conversacional

El asistente recibirá mensajes desde la web y utilizará el modelo para interpretar intención y criterios en un formato estructurado validado por el backend. La aplicación resolverá fechas y consultará Eventos con criterios validados; las tarjetas y enlaces se construirán con datos del catálogo, no con identificadores o hechos inventados por el modelo. El detalle consultará inventario vigente; si el chat no verifica stock, hablará de eventos encontrados, no de entradas disponibles. Véase [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).

Para «próximo fin de semana», lunes a jueves se usa el viernes a domingo inmediatamente siguiente; viernes a domingo se solicita elegir entre fin de semana en curso y siguiente. La aplicación, no el modelo, calculará rangos con zona horaria de Argentina y un reloj controlable en pruebas. El asistente residirá inicialmente en un módulo separado de Compras y utilizará Ollama configurado localmente; la variante de modelo se elegirá tras probar calidad y latencia en el equipo de presentación.

El contrato inicial es `POST /asistente/mensajes`: la primera solicitud contiene `mensaje`; una aclaración contiene `conversacion_id` y `opcion`. Las respuestas normales usan `estado` (`resultados`, `aclaracion` o `sin_resultados`), `mensaje`, `opciones` y `eventos`, con referencia de conversación cuando corresponda. La conversación se vincula al visitante o cuenta correspondiente; la duración y el contrato exacto de referencias vencidas quedan pendientes.

### Acceso y límites del chat

Los visitantes pueden buscar sin acceder al historial. Las recomendaciones personalizadas requieren identidad de cliente validada y solo utilizan datos propios. El servidor aplica controles atómicos y compartidos por IP y dispositivo para tres consultas diarias de visitante, y un límite inicial configurable de 30 por cuenta autenticada; los contadores se reinician a medianoche de Argentina. Al alcanzar cualquiera de los límites anónimos se solicita iniciar sesión. El dispositivo se identifica mediante una cookie aleatoria sin datos personales; no garantiza identidad y una IP puede representar a varias personas. La extracción de IP solo confiará en proxies configurados.

Una aclaración no consume una consulta adicional y un error sin respuesta no descuenta cuota. Cuota agotada responde `429` con hora de reinicio; falla del modelo, catálogo o verificación de cuota responde `503` con reintento. Si Redis falla al comprobar la cuota, el chat no procesa la consulta, mientras que el catálogo conserva su fallback a PostgreSQL. Se requiere un control adicional de ráfagas; su umbral, la contabilización atómica de reservas y reembolsos de cuota y la conservación de contadores quedan pendientes de diseño. La conversación tendrá límites de tamaño y tiempo, y no se enviarán credenciales al proveedor.

### Base web compartida

La presentación usará Docker Compose como entorno local de desarrollo y un único origen web; el proxy de Vite dirigirá las rutas a los servicios. Se preparará una base común de navegación y sesión antes de integrar los verticales, preservando acceso y administración. Las rutas acordadas son `#catalogo` (inicio público), `#eventos/:id`, `#cuenta`, `#mis-entradas`, `#preferencias` y `#asistente`. El catálogo y el detalle serán públicos; los recorridos protegidos solicitan sesión y regresan a la pantalla de origen sin ejecutar automáticamente una compra.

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
