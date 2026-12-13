# gestion-eventos-web Specification

## Purpose

Permitir que una persona organizadora habilitada consulte sus eventos propios, cree nuevos eventos, edite información y modalidades admitidas, y ejecute bajas lógicas desde el cliente web, manteniendo validación cliente consistente en catálogo.

## Requirements

### Requirement: Listado de eventos propios en `#organizador`
El cliente web MUST listar en `#organizador` únicamente los eventos cuyo `owner_id` coincide con la cuenta autenticada usando `GET /eventos`, mostrando ubicación o indicación histórica sin ubicación, fecha y estado (`Activo` o `Inactivo`), junto con accesos a `#editar` y `#editar/:id`.

#### Scenario: Visualización de eventos propios activos e inactivos
- **WHEN** un organizador habilitado accede a `#organizador`
- **THEN** el cliente consulta `GET /eventos` y muestra sus eventos propios activos e inactivos con fecha, estado y ubicación o texto indicativo si carecen de ubicación

#### Scenario: Exclusión de eventos de otros propietarios
- **WHEN** `GET /eventos` devuelve eventos cuyo `owner_id` pertenece a otras cuentas
- **THEN** el cliente oculta los eventos ajenos en `#organizador`

#### Scenario: Estado vacío cuando el organizador no tiene eventos
- **WHEN** el organizador habilitado aún no registró eventos propios
- **THEN** el cliente muestra un mensaje de estado vacío con acceso directo a crear el primer evento (`#editar`)

#### Scenario: Sesión rechazada o servicio no disponible al listar
- **WHEN** la consulta de eventos o de cuenta falla por sesión inválida (`401`) o indisponibilidad del servicio (`503`/red)
- **THEN** ante `401` el cliente invalida la sesión hacia `#acceso`, y ante fallos del servicio informa el error con opción de reintentar

### Requirement: Baja lógica web de eventos en `#organizador`
El cliente web MUST requerir confirmación explícita antes de enviar `DELETE /eventos/{id}` con token Bearer sobre un evento activo en `#organizador`, actualizando el estado visual a `Inactivo` sin ofrecer reactivación.

#### Scenario: Confirmación y baja lógica exitosa
- **WHEN** un organizador habilitado selecciona `Dar de baja` sobre un evento activo y confirma la acción
- **THEN** el cliente envía `DELETE /eventos/{id}` con `Authorization: Bearer` y actualiza el evento a `Inactivo` sin mostrar botón de reactivación

#### Scenario: Cancelación de la confirmación de baja
- **WHEN** el organizador cancela la confirmación inline de baja
- **THEN** el cliente no envía solicitudes HTTP y el evento permanece `Activo`

#### Scenario: Error de autorización, inexistencia o servicio en baja lógica
- **WHEN** `DELETE /eventos/{id}` responde `401`, `403`, `404` o `503`/red
- **THEN** ante `401` invalida la sesión; ante `403`, `404` o `503` informa el rechazo sin modificar falsamente el estado local del evento

### Requirement: Alta web de eventos en `#editar`
El cliente web MUST permitir crear eventos desde `#editar` enviando `POST /eventos` con token Bearer de organizador habilitado, validando datos base, ubicación obligatoria, imagen opcional, fecha con offset de zona horaria y al menos una modalidad `general` o `numerado`.

#### Scenario: Creación exitosa combinando modalidades general y numerada
- **WHEN** un organizador habilitado completa datos válidos con ubicación obligatoria (`ciudad`, `provincia`), fecha válida y modalidades `general` y `numerado` en `#editar`
- **THEN** el cliente envía `POST /eventos` con `fecha` en ISO 8601 con offset timezone y redirige a `#organizador` mostrando confirmación del alta

#### Scenario: Validación cliente de campos base, ubicación e imagen opcional
- **WHEN** faltan `nombre`, `venue`, `ciudad`, `provincia` o `fecha`, se superan longitudes máximas (`255` en nombre/lugar, `120` en ubicación) o `imagen_url` no usa esquema `http`/`https` de hasta 500 caracteres
- **THEN** el cliente muestra el error en el formulario sin emitir `POST /eventos` y conserva los valores ingresados

#### Scenario: Validación cliente de modalidades y asientos numerados
- **WHEN** una modalidad general carece de `precio >= 0` o `cupo >= 0` entero, o una modalidad numerada contiene nombres de sector repetidos, `fila` inválida (`1..10`), formato inválido, rango invertido o números de asiento duplicados
- **THEN** el cliente informa el error de validación antes de enviar la petición y conserva el borrador

#### Scenario: Rechazo remoto o indisponibilidad al crear evento
- **WHEN** `POST /eventos` devuelve `400`, `401`, `403` o `503`/red
- **THEN** ante `401` invalida la sesión hacia `#acceso`; ante `400`, `403` (rol deshabilitado/sin permisos) o `503` muestra un mensaje comprensible sin perder el contenido del formulario

### Requirement: Edición web de eventos en `#editar/:id`
El cliente web MUST precargar en `#editar/:id` el evento propio mediante `GET /eventos/{id}` y guardar cambios con `PUT /eventos/{id}`, respetando la regla pareada de ubicación histórica, la preservación de `id` en modalidades existentes y de nombres exactos de sus sectores (incluidos espacios al final), y el manejo de conflictos `409`.

#### Scenario: Edición exitosa preservando modalidad numerada existente
- **WHEN** un organizador habilitado edita campos base o precios de una modalidad `general` o `numerado` existente (`id` presente)
- **THEN** el cliente envía `PUT /eventos/{id}` conservando los `id` de modalidades existentes, el nombre exacto de sus sectores existentes (incluso si tienen espacios al final) y los asientos originales de los sectores numerados, y vuelve a `#organizador` tras recibir `200 OK`

#### Scenario: Edición de evento histórico sin ubicación vs evento con ubicación
- **WHEN** el evento precargado no tiene ubicación previa (`ciudad` y `provincia` nulas) y el organizador deja ambos campos vacíos o completa ambos juntos, o cuando intenta borrar ubicación de un evento que ya la tenía o enviar solo uno de ambos campos
- **THEN** el cliente permite mantener ambos nulos solo si el evento previo carecía de ubicación (o enviar ambos completos), y bloquea en cliente enviar un único campo o vaciar una ubicación existente

#### Scenario: Agregado o eliminación de modalidades y conflicto 409 por reservas
- **WHEN** el organizador agrega una modalidad nueva (sin `id`), quita una sin historial o quita una con reservas previas y `PUT /eventos/{id}` responde `409 Conflict`
- **THEN** las modalidades nuevas validan unicidad de nombres de sector al enviarse completas y, ante `409 Conflict`, el cliente informa que la modalidad posee historial de reservas conservando el formulario editable sin perder cambios

#### Scenario: Evento existente con nombres de sector duplicados en una modalidad numerada
- **WHEN** el evento precargado en `#editar/:id` posee dos o más sectores con nombres repetidos dentro de una misma modalidad numerada
- **THEN** el cliente advierte el conflicto de sectores duplicados y bloquea el envío de `PUT /eventos/{id}` para evitar sobrescrituras ambiguas de precios

#### Scenario: Evento ajeno, inexistente o fallo de sesión en edición
- **WHEN** `GET /eventos/{id}` o `PUT /eventos/{id}` devuelve `404` o corresponde a otro `owner_id`, o falla por `401`/`403`/`503`
- **THEN** ante evento ajeno o `404` bloquea el guardado informando inexistencia o falta de propiedad; ante `401` invalida la sesión; ante `403`/`503` informa el error conservando datos

### Requirement: Validación cliente de rango en catálogo (`#catalogo`)
El cliente web MUST validar antes de consultar `GET /eventos/catalogo` que el rango entre `Desde` y `Hasta` no sea invertido y no supere 365 días calendario.

#### Scenario: Rango límite de 365 días permitido
- **WHEN** una persona filtra en `#catalogo` con `Hasta` exactamente 365 días posterior a `Desde`
- **THEN** el cliente considera válido el rango y ejecuta `GET /eventos/catalogo`

#### Scenario: Rango invertido o mayor a 365 días bloqueado en cliente
- **WHEN** una persona selecciona `Desde` posterior a `Hasta` o un rango superior a 365 días y envía el formulario
- **THEN** el cliente muestra el mensaje de validación en el navegador y no dispara ninguna petición al backend
