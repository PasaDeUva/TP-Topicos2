# ADR-0015: Cache del catálogo descriptivo con Redis

- Estado: Propuesto
- Fecha: 2026-11-30

## Contexto

La Etapa II incorpora recomendaciones y una estrategia de cache. `events-service` es dueño del catálogo; su respuesta actual incluye también estados de asientos que cambian con las reservas. Redis no forma parte del entorno actual.

## Decisión

`events-service` gestionará un cache compartido en Redis con patrón cache-aside para datos descriptivos públicos del catálogo. La información persistida en Eventos sigue siendo la fuente de verdad. El servicio invalidará las entradas afectadas al crear, editar o dar de baja eventos y aplicará un TTL de respaldo de 60 segundos. Si Redis no está disponible, consultará la fuente de datos.

La disponibilidad de cupos y asientos no se cacheará para decisiones de compra. Las recomendaciones personalizadas tampoco se incluirán en un cache compartido en esta etapa. Se definirá una representación descriptiva que no incluya estados dinámicos de inventario.

## Consecuencias

### Positivas

- Las instancias de Eventos pueden reutilizar los datos descriptivos cacheados.
- La caída del cache no bloquea la consulta del catálogo mientras la fuente de datos esté disponible.
- El TTL limita la permanencia de entradas obsoletas si falla la invalidación, sujeto al diseño de concurrencia de lecturas y escrituras.

### Negativas

- Redis agrega una dependencia operativa, configuración y pruebas de falla.
- Una invalidación fallida puede dejar datos descriptivos desactualizados temporalmente.
- La invalidación concurrente y la separación entre catálogo e inventario requieren diseño y pruebas explícitos.

## Alternativas consideradas

- **Memoria local por instancia:** más simple, pero no comparte entradas ni coordina invalidaciones entre instancias.
- **Cache HTTP o CDN:** reduce infraestructura de aplicación, pero requiere coordinar la frescura y no resuelve por sí solo el cache compartido dentro de Eventos.
- **Sin cache:** evita infraestructura adicional, pero no aborda la estrategia de cache planteada para la Etapa II.
