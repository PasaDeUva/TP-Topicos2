# flujo-compras-web Specification

## Purpose

Permitir que una persona cliente autenticada complete desde el cliente web la selección de entrada en el detalle del evento, revise el resumen y confirme su compra contra `compras-service`, visualice el comprobante y consulte su historial en Mis entradas.

## ADDED Requirements

### Requirement: Continuación desde el detalle del evento
El cliente web MUST permitir avanzar al resumen de compra (`#compra`) desde `#eventos/:id` cuando la persona esté autenticada con rol `cliente` activo, el evento esté activo y la selección de modalidad y asiento (si es `numerado`) sea válida.

#### Scenario: Selección válida en modalidad general
- **GIVEN** un evento activo con modalidad `general` y cupo disponible, y una sesión con rol `cliente` activo
- **WHEN** la persona pulsa `Continuar con la compra`
- **THEN** el cliente web navega a `#compra` conservando la selección del evento y modalidad

#### Scenario: Modalidad numerada sin asiento seleccionado
- **GIVEN** un evento activo con modalidad `numerado` seleccionada y ningún asiento elegido
- **WHEN** la persona pulsa `Continuar con la compra`
- **THEN** el cliente web permanece en `#eventos/:id`, muestra el mensaje de error `Elegí un asiento para continuar.` con rol de alerta y enfoca el aviso

#### Scenario: Visitante sin sesión pulsa ingresar para continuar
- **GIVEN** una persona sin sesión autenticada en `#eventos/:id`
- **WHEN** pulsa `Ingresar para continuar`
- **THEN** el cliente redirige a `#acceso` y, tras iniciar sesión, retorna a `#eventos/:id` sin ejecutar la compra automáticamente

### Requirement: Resumen y confirmación de compra en `#compra`
El cliente web MUST mostrar en `#compra` el resumen de la entrada seleccionada (evento, fecha, lugar, modalidad, asiento si aplica y precio) y permitir confirmar enviando `POST /compras` con token Bearer y cabecera `Idempotency-Key`.

#### Scenario: Confirmación exitosa de compra
- **GIVEN** una selección válida en `#compra` para un evento y modalidad activos
- **WHEN** el cliente pulsa `Confirmar compra` y `compras-service` responde 201 Created o 200 OK
- **THEN** el cliente web navega a `#confirmacion/:id` mostrando el comprobante de la compra registrada

#### Scenario: Acceso directo a `#compra` sin selección previa
- **WHEN** una persona autenticada navega directamente a `#compra` sin una selección pendiente en memoria
- **THEN** el cliente informa que debe seleccionar un evento desde el catálogo y ofrece un enlace hacia `#catalogo`

### Requirement: Idempotencia y manejo de errores en `#compra`
El cliente web MUST reutilizar la misma `Idempotency-Key` ante reintentos del mismo intento de compra y MUST informar de forma diferenciada conflictos de disponibilidad (`409`), indisponibilidad del servicio (`503`) y sesión inválida (`401`).

#### Scenario: Conflicto de cupo o asiento al confirmar
- **WHEN** `POST /compras` responde `409 Conflict`
- **THEN** el cliente web permanece en `#compra`, muestra un mensaje de conflicto de disponibilidad y ofrece volver al detalle del evento para actualizar y elegir otra opción

#### Scenario: Error transitorio del servicio al confirmar
- **WHEN** `POST /compras` falla por error de red o responde `503 Service Unavailable`
- **THEN** el cliente web muestra un error recuperable y permite reintentar enviando la misma `Idempotency-Key`

#### Scenario: Sesión inválida o revocada al confirmar
- **WHEN** `POST /compras` responde `401 Unauthorized`
- **THEN** el cliente web invalida la sesión local y redirige a `#acceso`

### Requirement: Comprobante de compra en `#confirmacion/:id`
El cliente web MUST mostrar en `#confirmacion/:id` el detalle confirmado de la compra (`id`, `reserva_id`, estado, evento, fecha, lugar, modalidad y asiento si corresponde) y un acceso directo a `#entradas`, soportando recarga directa mediante `GET /compras/{id}`.

#### Scenario: Visualización tras confirmar o recargar comprobante
- **GIVEN** una compra confirmada perteneciente al cliente autenticado
- **WHEN** accede a `#confirmacion/:id` directamente o tras confirmar en `#compra`
- **THEN** el cliente web muestra el comprobante con los datos de la compra y el enlace `Ver mis entradas` hacia `#entradas`

#### Scenario: Compra inexistente o ajena en `#confirmacion/:id`
- **WHEN** `GET /compras/{id}` responde `404 Not Found`
- **THEN** el cliente web informa que el comprobante no está disponible y ofrece volver a `#entradas` o `#catalogo`

### Requirement: Historial de compras en `#entradas`
El cliente web MUST listar en `#entradas` (y su alias `#mis-entradas`) las compras del cliente autenticado obtenidas desde `GET /compras`, enriquecidas con la información del evento correspondiente y un enlace al comprobante (`#confirmacion/:id`).

#### Scenario: Cliente con compras registradas
- **GIVEN** una cuenta autenticada con rol `cliente` activo y compras registradas
- **WHEN** accede a `#entradas`
- **THEN** el cliente web muestra las tarjetas de compra ordenadas según la respuesta del backend con fecha, estado, evento, modalidad/asiento, identificadores y enlace `Ver detalle`

#### Scenario: Cliente sin compras registradas
- **GIVEN** una cuenta autenticada con rol `cliente` activo sin compras
- **WHEN** accede a `#entradas`
- **THEN** el cliente web muestra un estado vacío informativo con acceso para explorar `#catalogo`

#### Scenario: Error al consultar el historial de compras
- **WHEN** `GET /compras` falla por error de red o respuesta `5xx`
- **THEN** el cliente web informa que no se pudieron cargar las entradas y ofrece una acción `Reintentar`

### Requirement: Restricción de acceso por sesión y rol cliente activo
El cliente web MUST proteger las rutas `#compra`, `#confirmacion/:id` y `#entradas` exigiendo sesión autenticada y rol `cliente` activo, sin ejecutar compras ni exponer listados si el rol requerido no está activo.

#### Scenario: Visitante sin sesión intenta acceder a rutas de compra
- **WHEN** una persona sin sesión navega a `#compra`, `#confirmacion/:id` o `#entradas`
- **THEN** el cliente reemplaza la entrada protegida hacia `#acceso` conservando el destino para retornar tras iniciar sesión

#### Scenario: Cuenta autenticada sin rol cliente activo
- **WHEN** una cuenta autenticada sin rol `cliente` activo accede a `#compra`, `#confirmacion/:id`, `#entradas` o intenta continuar desde `#eventos/:id`
- **THEN** el cliente informa que se requiere rol `cliente` activo y ofrece enlaces a `#cuenta` y `#catalogo`
