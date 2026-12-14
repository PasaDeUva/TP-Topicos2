# Spec Delta

## ADDED Requirements

### Requirement: Autenticación de servicio en endpoints de reservas
El sistema MUST exigir credenciales de servicio válidas (`X-Service-Id` y `X-Service-Token`) en los endpoints de creación (`POST .../reservas`), liberación (`DELETE .../reservas/{reserva_id}`) y confirmación (`POST .../reservas/{reserva_id}/confirmar`) de reservas en `events-service`.

#### Scenario: Solicitud de reserva sin credenciales de servicio
- **WHEN** un cliente envía `POST .../reservas`, `DELETE .../reservas/{reserva_id}` o `POST .../reservas/{reserva_id}/confirmar` sin los headers `X-Service-Id` o `X-Service-Token`
- **THEN** `events-service` rechaza la solicitud con código `401 Unauthorized` sin modificar reservas ni asientos

#### Scenario: Solicitud de reserva con token de servicio inválido o servicio no autorizado
- **WHEN** un cliente envía credenciales de servicio incorrectas o pertenecientes a un servicio sin permiso de reservas
- **THEN** `events-service` rechaza la solicitud con código `401 Unauthorized` o `403 Forbidden` sin modificar el estado del inventario

#### Scenario: Solicitud autorizada desde compras-service
- **WHEN** `compras-service` invoca la creación, liberación o confirmación de una reserva enviando `X-Service-Id` y `X-Service-Token` válidos
- **THEN** `events-service` autoriza la operación y aplica las reglas de concurrencia, TTL e inventario vigentes
