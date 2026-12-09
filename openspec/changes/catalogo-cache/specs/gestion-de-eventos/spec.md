# Spec Delta

## MODIFIED Requirements

### Requirement: Alta de evento
El sistema SHALL permitir crear un evento con modalidades mediante `POST /eventos`. `nombre`, ciudad y provincia son obligatorios. La cuenta autenticada MUST ser organizador habilitado y propietario; `owner_id` es opcional y MUST coincidir si se envía. El sistema SHALL generar los UUIDs. Las modalidades generales SHALL exigir precio y cupo; las numeradas SHALL exigir sectores con nombre, precio y asientos (fila y número).

#### Scenario: Creación exitosa de evento
- **WHEN** un organizador habilitado envía `POST /eventos` con `nombre`, `venue`, `fecha`, ciudad, provincia y al menos una modalidad válida de tipo `numerado` o `general`
- **THEN** el sistema genera un UUID para el evento y sus modalidades, asigna como propietario la cuenta autenticada, persiste la entidad con `activo: true` y responde con código 201 Created

#### Scenario: Creación rechazada por `nombre` faltante
- **WHEN** un organizador habilitado envía `POST /eventos` omitiendo el campo `nombre`
- **THEN** el sistema responde con código 400 Bad Request y cuerpo `{"detail": "invalid body"}`

#### Scenario: Creación rechazada por ubicación faltante
- **WHEN** un organizador habilitado solicita crear un evento sin ciudad o provincia
- **THEN** el sistema rechaza la solicitud sin crear el evento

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
El sistema SHALL permitir que el organizador habilitado y propietario registre y actualice ciudad y provincia de un evento. Los datos SHALL estar disponibles en el catálogo descriptivo. Los eventos anteriores sin ubicación estructurada MUST seguir siendo consultables y editables sin inventar una ubicación.

#### Scenario: Registrar ubicación
- **WHEN** un organizador autorizado crea o edita un evento e indica ciudad y provincia válidas
- **THEN** el sistema conserva ambos campos y los devuelve en el catálogo descriptivo

#### Scenario: Evento anterior sin ubicación
- **WHEN** se consulta un evento previo a la incorporación de esos campos que no tiene ciudad registrada
- **THEN** el evento sigue disponible para consulta y el sistema no inventa su ubicación

### Requirement: Búsqueda por ciudad y fechas
El sistema SHALL ofrecer `GET /eventos/catalogo` con filtros opcionales por ciudad, provincia y rango de fechas. La consulta SHALL devolver eventos activos coincidentes y paginar con 20 resultados por defecto y máximo 100. Un rango de fechas no MUST exceder un año; ambos extremos incluyen el día completo en la zona horaria de Argentina.

#### Scenario: Eventos coincidentes
- **WHEN** se consulta por Córdoba capital y un intervalo de fechas
- **THEN** se devuelven eventos activos con la ciudad y provincia correspondientes dentro del intervalo

#### Scenario: Ubicación desconocida
- **WHEN** un evento no tiene ubicación estructurada y se filtra por ciudad
- **THEN** el evento no se presenta como coincidencia confirmada para esa ciudad

#### Scenario: Evento inactivo
- **WHEN** un evento que coincide con los filtros se encuentra inactivo
- **THEN** la consulta no lo incluye entre los resultados

#### Scenario: Rango excedido
- **WHEN** se solicita un intervalo mayor a un año
- **THEN** el sistema rechaza los filtros sin consultar un intervalo más amplio

#### Scenario: Límites de paginación
- **WHEN** se omite el tamaño de página o se solicita uno mayor a 100
- **THEN** se usa el tamaño predeterminado de 20 si se omitió y nunca se devuelven más de 100 eventos por página

### Requirement: Representación descriptiva del catálogo
La consulta descriptiva SHALL incluir identificador, nombre, descripción opcional, fecha, ciudad, provincia, lugar, imagen opcional y modalidades con identificador, nombre y tipo. La respuesta SHALL incluir `eventos`, `pagina` y `total_paginas` y MUST NOT incluir cupos ni estados de asientos.

#### Scenario: Datos sin inventario dinámico
- **WHEN** una persona consulta el catálogo descriptivo
- **THEN** recibe los datos descriptivos y la paginación sin cupos ni estados de asientos

### Requirement: Imagen descriptiva opcional
El catálogo descriptivo SHALL permitir representar una URL de imagen opcional por evento. Si no hay imagen, la ausencia MUST poder comunicarse sin impedir la consulta.

#### Scenario: Evento sin imagen
- **WHEN** un evento no tiene imagen registrada
- **THEN** el catálogo devuelve sus demás datos y la interfaz puede mostrar una alternativa visual
