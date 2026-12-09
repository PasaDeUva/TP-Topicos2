# Spec Delta

## Purpose

Permitir que visitantes y usuarios autenticados exploren el catálogo público paginado de eventos, filtren por ubicación y fechas, y consulten el detalle con disponibilidad vigente desde la interfaz web.

## ADDED Requirements

### Requirement: Exploración pública y paginada del catálogo
El cliente web SHALL mostrar el catálogo público paginado (`#catalogo`) mediante `GET /eventos/catalogo` sin requerir sesión iniciada. Cada tarjeta SHALL mostrar nombre, fecha, ciudad, provincia, `venue` e imagen (o alternativa visual si `imagen_url` falta o falla al cargar), permitiendo navegar páginas y mostrando estados de carga, vacío y error con reintento.

#### Scenario: Carga inicial del catálogo público
- **WHEN** una persona visita `#catalogo` y `GET /eventos/catalogo` devuelve eventos activos
- **THEN** la interfaz muestra las tarjetas descriptivas y los controles de paginación sin exigir inicio de sesión

#### Scenario: Cambio de página
- **WHEN** una persona avanza o retrocede de página en la paginación del catálogo
- **THEN** el cliente solicita la página correspondiente conservando los filtros activos

#### Scenario: Imagen ausente o fallida
- **WHEN** un evento tiene `imagen_url` nula o su imagen falla al cargar en el navegador
- **THEN** la tarjeta muestra una alternativa visual accesible sin ocultar los datos del evento

#### Scenario: Catálogo vacío o servicio no disponible
- **WHEN** no hay eventos coincidentes o falla la consulta a Eventos
- **THEN** el cliente muestra respectivamente un estado vacío claro o un error con opción de reintento

### Requirement: Filtrado web por ubicación y fechas
El cliente web SHALL ofrecer filtros por `ciudad`, `provincia`, `fecha_desde` y `fecha_hasta`, además de una acción para limpiar filtros. El cliente SHALL validar en interfaz que `fecha_desde <= fecha_hasta` y que el rango no supere 365 días, conservando los criterios ingresados si ocurre un error.

#### Scenario: Búsqueda combinada exitosa
- **WHEN** una persona ingresa ciudad, provincia o intervalo válido de fechas y ejecuta la búsqueda
- **THEN** el cliente consulta `GET /eventos/catalogo` desde la página 1 con los filtros ingresados y actualiza las tarjetas

#### Scenario: Validación de rango inválido en cliente
- **WHEN** la persona ingresa `fecha_desde` posterior a `fecha_hasta` o un intervalo mayor a 365 días
- **THEN** el cliente muestra un mensaje de validación sin enviar la solicitud al servidor

#### Scenario: Limpieza de filtros
- **WHEN** la persona limpia los filtros aplicados
- **THEN** el cliente restablece los campos y vuelve a consultar la página 1 sin filtros

### Requirement: Consulta web de detalle y disponibilidad en vivo
El cliente web SHALL mostrar en `#eventos/:id` el detalle del evento (`GET /eventos/{id}`) y la disponibilidad vigente (`GET /eventos/{id}/modalidades/{mid}/disponibilidad`), accesible desde tarjetas del catálogo o enlace directo. SHALL mostrar cupos disponibles en modalidades generales y mapa de sectores/asientos (`libre`, `reservado`, `vendido`) en modalidades numeradas.

#### Scenario: Detalle con modalidad general disponible
- **WHEN** se abre `#eventos/:id` de un evento activo con modalidad general
- **THEN** el cliente muestra descripción, ubicación, `venue`, precio y disponibilidad real obtenida de `/disponibilidad`

#### Scenario: Detalle con modalidad numerada y mapa de asientos
- **WHEN** se abre `#eventos/:id` de un evento activo con modalidad numerada
- **THEN** el cliente consulta `/disponibilidad` para liberar reservas vencidas y muestra sectores con precios y asientos diferenciando `libre`, `reservado` y `vendido`

#### Scenario: Evento inactivo o agotado
- **WHEN** el evento consultado tiene `activo: false` o sus modalidades no poseen disponibilidad
- **THEN** la interfaz informa el estado sin habilitar la selección de compra

#### Scenario: Evento inexistente o error de consulta
- **WHEN** `events-service` responde 404 Not Found o falla la consulta del detalle
- **THEN** el cliente informa que el evento no existe o muestra un error recuperable con reintento

### Requirement: Selección de entrada y compatibilidad con acceso
El cliente web SHALL permitir elegir una modalidad disponible y, si es numerada, un asiento en estado `libre`, exponiendo la selección válida para continuar hacia la compra (`POST /compras`). La navegación pública SHALL conservar intactos la sesión web de Identity, el perfil de cuenta y el panel administrativo.

#### Scenario: Selección válida para continuar
- **WHEN** una persona selecciona una modalidad general con disponibilidad o un asiento `libre` de una modalidad numerada
- **THEN** el cliente deja disponible esa selección para iniciar o continuar el flujo de compra sin requerir recarga

#### Scenario: Intento de seleccionar asiento ocupado o avanzar sin asiento
- **WHEN** un asiento está `reservado` o `vendido`, o se intenta continuar en modalidad numerada sin elegir asiento
- **THEN** el cliente impide seleccionar el asiento ocupado y solicita elegir un asiento `libre`

#### Scenario: Preservación de sesión y acceso existentes
- **WHEN** una persona navega entre `#catalogo`, `#eventos/:id` y `#cuenta`
- **THEN** el cliente mantiene el token de acceso únicamente en memoria y conserva los flujos de acceso, cuenta y administración
