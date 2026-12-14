# gestion-de-eventos Specification

## Purpose
Define el comportamiento observable para la gestión mínima del catálogo de eventos: alta, consulta, edición completa y baja lógica de eventos junto con sus modalidades de entrada (numerada o general). Las reservas, el control de stock y la concurrencia quedan fuera de este change.

## Requirements

### Requirement: Alta de evento
El sistema SHALL permitir crear un evento con modalidades mediante `POST /eventos`. `nombre`, `ciudad` y `provincia` son obligatorios; `imagen_url` es opcional (`http`/`https`). La cuenta autenticada MUST ser organizador habilitado y propietario; `owner_id` es opcional y MUST coincidir si se envía. El sistema SHALL generar los UUIDs. Las modalidades generales SHALL exigir precio y cupo; las numeradas SHALL exigir sectores con nombre, precio y asientos (fila y número).

#### Scenario: Creación exitosa de evento
- **WHEN** un organizador habilitado envía `POST /eventos` con `nombre`, `venue`, `fecha`, `ciudad`, `provincia`, `imagen_url` opcional y al menos una modalidad válida de tipo `numerado` o `general`
- **THEN** el sistema genera un UUID para el evento y sus modalidades, asigna como propietario la cuenta autenticada, persiste la entidad con `activo: true` y responde con código 201 Created

#### Scenario: Creación rechazada por `nombre` faltante
- **WHEN** un organizador habilitado envía `POST /eventos` omitiendo el campo `nombre`
- **THEN** el sistema responde con código 400 Bad Request y cuerpo `{"detail": "invalid body"}`

#### Scenario: Creación rechazada por ubicación faltante
- **WHEN** un organizador habilitado solicita crear un evento sin `ciudad` o `provincia`, o con valores en blanco
- **THEN** el sistema responde con código 400 Bad Request y cuerpo `{"detail": "invalid body"}` sin crear el evento

#### Scenario: Creación rechazada por `tipo` inválido
- **WHEN** un organizador habilitado envía `POST /eventos` con una modalidad cuyo `tipo` no es `numerado` ni `general`
- **THEN** el sistema responde con código 400 Bad Request y cuerpo `{"detail": "invalid body"}`

#### Scenario: Creación rechazada por `precio` faltante en modalidad general
- **WHEN** un organizador habilitado envía `POST /eventos` con una modalidad de tipo `general` sin `precio`
- **THEN** el sistema responde con código 400 Bad Request y cuerpo `{"detail": "invalid body"}`

#### Scenario: Creación rechazada por `cupo` faltante en modalidad general
- **WHEN** un organizador habilitado envía `POST /eventos` con una modalidad de tipo `general` sin `cupo`
- **THEN** el sistema responde con código 400 Bad Request y cuerpo `{"detail": "invalid body"}`

#### Scenario: Creación exitosa de modalidad numerada con sectores y asientos
- **WHEN** un organizador habilitado envía `POST /eventos` con una modalidad de tipo `numerado` con lista de sectores con precio y asientos
- **THEN** el sistema persiste los sectores con su precio y los asientos con estado `libre`, y los incluye en la respuesta 201 Created

#### Scenario: Propietario proporcionado coincide
- **WHEN** un organizador habilitado envía su propio identificador en `owner_id`
- **THEN** el sistema acepta ese identificador respecto de la validación de propiedad

#### Scenario: Propietario proporcionado no coincide
- **WHEN** una persona envía un `owner_id` distinto de su cuenta autenticada
- **THEN** el sistema rechaza la solicitud sin crear un evento

#### Scenario: Sin autorización para crear
- **WHEN** una solicitud carece de sesión válida o la cuenta no tiene rol organizador habilitado
- **THEN** el sistema rechaza la creación sin modificar datos

### Requirement: Consulta de eventos y detalle
El sistema SHALL exponer la consulta del catálogo de eventos y detalle por identificador retornando cada evento tanto si su atributo `activo` es verdadero como si es falso. La respuesta SHALL incluir `precio` y `cupo` de cada modalidad general. Las modalidades de tipo `numerado` SHALL incluir la lista de sectores con su precio, sus asientos y su estado actual.

#### Scenario: Listado de eventos
- **WHEN** se solicita `GET /eventos`
- **THEN** el sistema responde con código 200 OK y la lista de todos los eventos registrados con sus modalidades, indicando el valor del campo `activo` de cada uno

#### Scenario: Detalle de evento existente
- **GIVEN** un evento registrado con un UUID determinado
- **WHEN** se solicita `GET /eventos/{id}`
- **THEN** el sistema responde con código 200 OK con la entidad completa incluyendo sus modalidades con `precio` y `cupo` (en general) o sectores con precio y asientos (en numerado)

#### Scenario: Consulta de evento inexistente
- **WHEN** se solicita `GET /eventos/{id}` con un UUID que no existe en el sistema
- **THEN** el sistema responde con código 404 Not Found

### Requirement: Edición completa de evento
El sistema SHALL permitir editar un evento y sus modalidades mediante `PUT /eventos/{id}`. La cuenta MUST tener sesión vigente, rol organizador habilitado y ser propietaria; `owner_id` es opcional y MUST coincidir si se envía. Las modalidades con `id` existente preservan sus entidades hijas; las sin `id` se crean. Las omitidas solo se eliminan sin historial de reservas; en caso contrario el sistema MUST responder 409 Conflict. La propiedad no se transfiere.

#### Scenario: Edición exitosa
- **GIVEN** un evento registrado sin reservas asociadas en sus modalidades a eliminar
- **WHEN** su propietario con rol organizador habilitado envía `PUT /eventos/{id}` con datos válidos y un conjunto de modalidades
- **THEN** el sistema actualiza los campos y las modalidades identificadas por `id`, crea las nuevas y elimina las omitidas sin historial, respondiendo con código 200 OK

#### Scenario: Edición exitosa preservando modalidad existente mediante id
- **GIVEN** un evento existente con una modalidad numerada o general con un `id` conocido
- **WHEN** su propietario con rol organizador habilitado envía `PUT /eventos/{id}` con dicho `id` y nuevos datos de nombre o precio
- **THEN** el sistema actualiza la modalidad conservando su UUID original y las relaciones con sus entidades hijas

#### Scenario: Edición rechazada por modalidades con reservas o ventas asociadas
- **GIVEN** un evento existente con una modalidad que posee al menos una reserva en cualquier estado (`activa`, `confirmada` o `liberada`)
- **WHEN** su propietario con rol organizador habilitado envía `PUT /eventos/{id}` omitiendo dicha modalidad del payload
- **THEN** el sistema responde con código 409 Conflict y preserva el evento y sus modalidades sin cambios

#### Scenario: Edición de evento inexistente
- **WHEN** un organizador habilitado envía `PUT /eventos/{id}` con un UUID que no existe en el sistema
- **THEN** el sistema responde con código 404 Not Found

#### Scenario: Edición rechazada por datos inválidos
- **WHEN** el propietario habilitado envía `PUT /eventos/{id}` omitiendo `nombre`, `precio` en general o con modalidades cuyo `tipo` no pertenece al enum
- **THEN** el sistema responde con código 400 Bad Request y cuerpo `{"detail": "invalid body"}`

#### Scenario: Edición de evento ajeno
- **WHEN** una cuenta intenta editar un evento que pertenece a otra cuenta
- **THEN** el sistema rechaza la solicitud sin modificar el evento

#### Scenario: Intento de cambiar propietario
- **WHEN** el propietario envía un `owner_id` distinto de su cuenta autenticada
- **THEN** el sistema rechaza la solicitud sin transferir ni modificar el evento

### Requirement: Baja lógica de evento
El sistema SHALL permitir dar de baja un evento mediante `DELETE /eventos/{id}`, marcando `activo = false` sin eliminar el registro de la base de datos. La cuenta MUST tener sesión vigente, rol organizador habilitado y ser propietaria del evento.

#### Scenario: Baja lógica exitosa
- **GIVEN** un evento activo con un UUID determinado
- **WHEN** su propietario con rol organizador habilitado envía `DELETE /eventos/{id}`
- **THEN** el sistema actualiza `activo` a `false` preservando el registro y responde con código 200 OK

#### Scenario: Baja de evento inexistente
- **WHEN** un organizador habilitado envía `DELETE /eventos/{id}` con un UUID que no existe en el sistema
- **THEN** el sistema responde con código 404 Not Found

#### Scenario: Baja de evento ajeno
- **WHEN** una cuenta intenta dar de baja un evento que pertenece a otra cuenta
- **THEN** el sistema rechaza la solicitud sin modificar el evento

### Requirement: Bitácora HTTP y correlación
El sistema SHALL interceptar cada solicitud HTTP para registrar en formato JSON estructurado a stdout: método, ruta, código de estado, tiempo transcurrido en milisegundos y un identificador de correlación `X-Correlation-Id`.

#### Scenario: Emisión de log estructurado
- **WHEN** se procesa cualquier solicitud HTTP
- **THEN** el sistema emite a stdout un registro JSON con `duration_ms`, `method`, `path`, `status_code` y `correlation_id`, propagando la cabecera `X-Correlation-Id` en la respuesta

### Requirement: Validación vigente para gestión de eventos
Eventos MUST verificar la sesión y el rol actual antes de autorizar nuevas operaciones de gestión y MUST rechazar la operación si Identity no puede verificarlos.

#### Scenario: Organizador deshabilitado después de iniciar sesión
- **WHEN** una cuenta intenta gestionar un evento después de que su rol organizador fue deshabilitado
- **THEN** Eventos rechaza la operación aunque su token no haya vencido

#### Scenario: Sesión revocada
- **WHEN** una cuenta intenta gestionar un evento con un token de una sesión revocada
- **THEN** Eventos rechaza la operación

#### Scenario: Identity no disponible
- **WHEN** Eventos no puede comprobar de forma confiable la sesión o los roles
- **THEN** rechaza la operación protegida sin modificar datos

### Requirement: Transporte para verificación de eventos
Eventos MUST usar HTTPS con verificación de certificados para comunicarse con Identity, salvo una excepción explícita de HTTP para desarrollo local o pruebas aisladas con credenciales de prueba.

#### Scenario: HTTP fuera del entorno local
- **WHEN** se configura HTTP hacia Identity fuera de desarrollo local o pruebas aisladas
- **THEN** Eventos no autoriza operaciones protegidas

#### Scenario: Excepción local no habilitada
- **WHEN** se configura HTTP local sin habilitar explícitamente la excepción
- **THEN** Eventos no autoriza operaciones protegidas

#### Scenario: Excepción local habilitada
- **WHEN** se habilita explícitamente HTTP en desarrollo local o pruebas aisladas con credenciales de prueba
- **THEN** Eventos puede verificar la sesión y los roles mediante esa configuración

### Requirement: Ubicación estructurada del evento
El sistema SHALL permitir que el organizador habilitado y propietario registre y actualice `ciudad` y `provincia` de un evento. Los datos SHALL exponerse en las consultas de eventos y en el catálogo descriptivo. Los eventos anteriores sin ubicación MUST seguir siendo consultables y editables sin inventar una ubicación, rechazando ediciones que informen solo uno de ambos campos.

#### Scenario: Registrar ubicación
- **WHEN** un organizador autorizado crea o edita un evento e indica `ciudad` y `provincia` válidas
- **THEN** el sistema conserva ambos campos y los devuelve en el detalle y en el catálogo descriptivo

#### Scenario: Evento anterior sin ubicación
- **WHEN** se consulta un evento previo a la incorporación de esos campos que no tiene `ciudad` registrada
- **THEN** el evento sigue disponible para consulta y el sistema no inventa su ubicación

#### Scenario: Edición de evento anterior sin ubicación
- **WHEN** su propietario habilitado envía `PUT /eventos/{id}` sobre un evento previo sin ubicación manteniéndola omitida, o enviando solo uno de ambos campos
- **THEN** el sistema permite la edición cuando se omiten ambos y responde 400 Bad Request si se envía solo uno

### Requirement: Búsqueda por ciudad y fechas
El sistema SHALL ofrecer `GET /eventos/catalogo` con parámetros opcionales `ciudad`, `provincia`, `fecha_desde`, `fecha_hasta`, `pagina` (>= 1, default 1) y `tamano` (>= 1, default 20, acotado a 100), admitiendo filtros parciales. Un rango MUST NOT exceder 365 días ni tener fechas invertidas, aplicando zona horaria de Argentina de forma inclusiva y ordenando por `fecha` y luego `id`.

#### Scenario: Eventos coincidentes
- **WHEN** se consulta por Córdoba capital y un intervalo de fechas
- **THEN** se devuelven eventos activos con la ciudad y provincia correspondientes dentro del intervalo

#### Scenario: Filtros parciales y página fuera de rango
- **WHEN** se envía solo un subconjunto de filtros opcionales, o se solicita una `pagina` mayor a `total_paginas`
- **THEN** el sistema aplica los filtros recibidos y responde 200 OK con `eventos: []` y el `total_paginas` real cuando la página excede los resultados

#### Scenario: Ubicación desconocida
- **WHEN** un evento no tiene ubicación estructurada y se filtra por `ciudad` o `provincia`
- **THEN** el evento no se presenta como coincidencia confirmada para ese filtro

#### Scenario: Evento inactivo
- **WHEN** un evento que coincide con los filtros se encuentra inactivo
- **THEN** la consulta no lo incluye entre los resultados

#### Scenario: Rango o paginación inválidos
- **WHEN** se solicita un intervalo mayor a 365 días, `fecha_desde > fecha_hasta`, `pagina < 1`, `tamano < 1` o filtros de texto vacíos
- **THEN** el sistema responde 400 Bad Request sin consultar un intervalo más amplio

#### Scenario: Tamaño de página por defecto al omitir tamano
- **WHEN** se consulta `GET /eventos/catalogo` omitiendo el parámetro `tamano`
- **THEN** el sistema utiliza un tamaño efectivo de 20 eventos por página

#### Scenario: Tope máximo de tamaño de página
- **WHEN** se consulta `GET /eventos/catalogo` solicitando un valor de `tamano` mayor a 100
- **THEN** el sistema limita el tamaño efectivo a 100 eventos por página

### Requirement: Representación descriptiva del catálogo
La consulta descriptiva SHALL incluir `id`, `nombre`, `descripcion` opcional, `fecha`, `ciudad`, `provincia`, `venue`, `imagen_url` opcional y `modalidades` (`id`, `nombre`, `tipo`). La respuesta SHALL incluir `eventos`, `pagina` y `total_paginas` y MUST NOT incluir cupos, precios ni estados de asientos.

#### Scenario: Datos sin inventario dinámico
- **WHEN** una persona consulta `GET /eventos/catalogo`
- **THEN** recibe los datos descriptivos con `venue` y paginación sin cupos, precios ni estados de asientos

### Requirement: Imagen descriptiva opcional
El catálogo descriptivo SHALL permitir representar una URL opcional en `imagen_url` (`http` o `https`, máximo 500 caracteres) por evento. Si no hay imagen, la ausencia MUST comunicarse con `null` sin impedir la consulta, y las URLs inválidas MUST rechazarse.

#### Scenario: Evento sin imagen
- **WHEN** un evento no tiene imagen registrada
- **THEN** el catálogo devuelve `imagen_url: null` junto con sus demás datos y la interfaz puede mostrar una alternativa visual

#### Scenario: URL de imagen inválida
- **WHEN** un organizador envía `imagen_url` con un esquema distinto de `http` o `https`, host o puerto inválidos o superando 500 caracteres
- **THEN** el sistema responde 400 Bad Request con cuerpo `{"detail": "invalid body"}`
