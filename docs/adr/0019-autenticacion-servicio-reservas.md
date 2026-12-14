# ADR-0019: Autenticación servicio-a-servicio para reservas entre Compras y Eventos

- Estado: Propuesto
- Fecha: 2026-12-14

## Contexto

Los endpoints de creación, liberación y confirmación de reservas en `events-service` (`POST .../reservas`, `DELETE .../reservas/{reserva_id}` y `POST .../reservas/{reserva_id}/confirmar`) actualmente no requieren autenticación. Al estar expuestos en red, cualquier cliente puede manipular reservas e inventario sin pasar por `compras-service` ni contar con una compra asociada.

## Decisión

`events-service` exigirá credenciales de servicio (`X-Service-Id` y `X-Service-Token`) en los endpoints de reservas, verificadas localmente mediante comparación en tiempo constante (`secrets.compare_digest`) contra un conjunto configurable de credenciales de servicio con permiso `reservations_write`. `compras-service` enviará sus credenciales de servicio a través de `EventsClient` en cada operación sobre reservas.

## Consecuencias

### Positivas

- Impide la creación, liberación o confirmación directa de reservas por clientes finales no autorizados.
- Evita llamadas HTTP adicionales a `identity-service` en la ruta crítica de concurrencia de reservas.
- Reutiliza el mismo esquema de headers (`X-Service-Id` / `X-Service-Token`) ya adoptado por `identity-service`.

### Negativas

- Requiere distribuir y rotar el token de servicio entre `compras-service` y `events-service` mediante configuración de entorno.
- Los tests y scripts que invoquen directamente los endpoints de reservas en `events-service` deben proveer credenciales de servicio válidas.

## Alternativas consideradas

- **Delegar la validación de servicio a `identity-service` por HTTP en cada reserva**: descartada por introducir latencia adicional y acoplamiento en operaciones sensibles a concurrencia.
- **Requerir JWT de usuario final en `events-service` para reservas**: descartada porque la orquestación de reserva/compra pertenece a `compras-service` y permitiría a un cliente autenticado crear reservas arbitrarias fuera del flujo de compra.
