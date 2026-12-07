# Spec Delta

## ADDED Requirements

### Requirement: Ubicación estructurada del evento
El sistema SHALL permitir que el organizador habilitado y propietario registre y actualice ciudad y provincia de un evento. Los datos SHALL estar disponibles en el catálogo descriptivo. Los eventos anteriores sin ubicación estructurada MUST seguir siendo consultables.

#### Scenario: Registrar ubicación
- **WHEN** un organizador autorizado crea o edita un evento e indica ciudad y provincia válidas
- **THEN** el sistema conserva ambos campos y los devuelve en el catálogo descriptivo

#### Scenario: Evento anterior sin ubicación
- **WHEN** se consulta un evento previo a la incorporación de esos campos que no tiene ciudad registrada
- **THEN** el evento sigue disponible para consulta y el sistema no inventa su ubicación

### Requirement: Búsqueda por ciudad y fechas
El sistema SHALL ofrecer una consulta paginada de eventos por ciudad, provincia y rango de fechas, con límites de intervalo explícitos. La búsqueda SHALL devolver únicamente eventos activos que coincidan con los filtros proporcionados, sin tratar los datos descriptivos cacheados como stock vigente.

#### Scenario: Eventos coincidentes
- **WHEN** se consulta por Córdoba capital y un intervalo de fechas
- **THEN** se devuelven eventos activos con la ciudad y provincia correspondientes dentro del intervalo

#### Scenario: Ubicación desconocida
- **WHEN** un evento no tiene ubicación estructurada y se filtra por ciudad
- **THEN** el evento no se presenta como coincidencia confirmada para esa ciudad

#### Scenario: Evento inactivo
- **WHEN** un evento que coincide con los filtros se encuentra inactivo
- **THEN** la consulta no lo incluye entre los resultados

### Requirement: Imagen descriptiva opcional
El catálogo descriptivo SHALL permitir representar una imagen opcional por evento. Si no hay imagen, la ausencia MUST poder comunicarse sin impedir la consulta.

#### Scenario: Evento sin imagen
- **WHEN** un evento no tiene imagen registrada
- **THEN** el catálogo devuelve sus demás datos y la interfaz puede mostrar una alternativa visual
