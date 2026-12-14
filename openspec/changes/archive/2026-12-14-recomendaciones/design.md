# Design

## Context

`GET /compras` protege el historial con la sesión y el rol del cliente. `events-service` provee el catálogo descriptivo público (`GET /eventos/catalogo`) y la disponibilidad vigente por evento (`catalogo-cache`). Este cambio introduce preferencias y recomendaciones personalizadas en `compras-service` junto con las vistas web asociadas.

## Goals / Non-Goals

**Goals:**
- Integrar preferencias, historial y catálogo manteniendo el aislamiento estricto por cuenta.
- Garantizar un orden determinista de recomendaciones según preferencias explícitas, historial o próximos eventos disponibles.
- Conectar los recorridos web de compra, compras propias, preferencias y recomendaciones.

**Non-Goals:**
- Almacenar datos privados o recomendaciones personalizadas en el cache compartido de Redis.
- Implementar el asistente conversacional o el cache del catálogo (abordados en cambios propios).

## Decisions

### Recomendaciones y preferencias en Compras

El módulo separado en `compras-service` gestiona preferencias persistidas por cuenta y consulta el historial propio y el catálogo de Eventos, conforme al [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md). Las operaciones de preferencias y recomendaciones reutilizan la verificación vigente de sesión y rol cliente; no aceptan un identificador ajeno como autoridad. La eliminación de preferencias restablece el criterio por historial.

Las preferencias explícitas opcionales son `texto`, `lugar`, `fecha_desde`, `fecha_hasta` y `tipo_modalidad` (`general` o `numerado`). El rango incluye ambos días; extremos iguales indican un día. Se asigna un punto por criterio coincidente sin excluir coincidencias parciales. Si no hay preferencias, se suma un punto por ciudad presente en compras anteriores y otro por modalidad ya comprada; si no hay señales históricas, se usan próximos eventos disponibles. Los empates se resuelven por fecha próxima y luego identificador. La normalización de texto y lugar se documentará y probará al implementar.

El contrato inicial propone `GET`, `PUT` y `DELETE /compras/preferencias` y `GET /compras/recomendaciones`, con identidad obtenida de la sesión. Las rutas estáticas deben resolverse antes de la ruta existente `/compras/{compra_id}`.

### Consumo de catálogo y disponibilidad

Compras consume la representación descriptiva pública de `events-service` para recomendar y consulta disponibilidad vigente en Eventos para comprobar los candidatos que se presentarán como disponibles. El catálogo descriptivo no constituye una garantía de stock: la reserva sigue siendo la operación autoritativa.

### Vistas web de Compras

Sobre la base web compartida (`#catalogo`, `#eventos/:id`, `#cuenta`), se integran las vistas de compra de una entrada, compras propias (`#mis-entradas`) y preferencias/recomendaciones (`#preferencias`). Los recorridos protegidos solicitan sesión y regresan a la pantalla de origen sin ejecutar automáticamente una compra.

### Alternativas

Un servicio independiente de recomendaciones facilita evolución separada, pero agrega despliegue e integración para el alcance actual, como se detalla en el [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md).

## Risks / Trade-offs

- **[Historial escaso o atributos insuficientes]** → Usar el caso inicial de próximos eventos cuando no exista historial; probar coincidencias parciales y resultados vacíos.
- **[Consulta de disponibilidad por candidato]** → Evitar llamadas innecesarias y medir el costo; nunca tratar el cache descriptivo como stock vigente.
- **[Datos privados en un cache compartido]** → Mantener preferencias, historial y recomendaciones personalizadas fuera del cache público.

## Migration Plan

1. Acordar el contrato de preferencias y recomendaciones (`GET`, `PUT`, `DELETE /compras/preferencias` y `GET /compras/recomendaciones`) y habilitar pruebas contra catálogo simulado.
2. Migrar la persistencia de preferencias en `compras-service` e implementar los endpoints y el algoritmo determinista de ordenamiento.
3. Integrar las vistas web de compra, `#mis-entradas` y `#preferencias`.
4. Verificar aislamiento, cliente nuevo, indisponibilidad de Eventos y suite E2E multiservicio. Para revertir, retirar las nuevas rutas y conservar o revertir la migración de preferencias según corresponda.
