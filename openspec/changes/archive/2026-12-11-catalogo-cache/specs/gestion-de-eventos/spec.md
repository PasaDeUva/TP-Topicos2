# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
