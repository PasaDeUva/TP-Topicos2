# cache-de-catalogo Specification

## Purpose

Mantener disponibles los datos descriptivos públicos del catálogo con una frescura acotada al utilizar cache compartido.

## Requirements

### Requirement: Frescura de datos descriptivos
El sistema SHALL invalidar el cache descriptivo afectado al crear, editar o dar de baja un evento. Las entradas MUST tener un TTL de respaldo máximo de 60 segundos.

#### Scenario: Edición de evento
- **WHEN** se modifica un evento y la invalidación se realiza correctamente
- **THEN** las lecturas posteriores del catálogo descriptivo no utilizan la entrada invalidada

#### Scenario: Fallo de invalidación
- **WHEN** falla la invalidación de una entrada previamente cacheada
- **THEN** esa entrada deja de utilizarse como máximo al transcurrir su TTL de 60 segundos

### Requirement: Continuidad sin cache
Si el cache no está disponible, el sistema MUST consultar la fuente de datos para servir el catálogo descriptivo cuando esta esté disponible.

#### Scenario: Cache inaccesible
- **WHEN** falla el acceso al cache y la fuente de datos responde
- **THEN** la consulta del catálogo descriptivo devuelve los datos de la fuente

### Requirement: Inventario y datos personalizados
El sistema MUST NOT usar el cache descriptivo compartido como fuente de disponibilidad de cupos o asientos ni para almacenar recomendaciones personalizadas.

#### Scenario: Consulta de disponibilidad
- **WHEN** cambia el estado de una reserva o asiento
- **THEN** la disponibilidad y las decisiones de compra se obtienen de la fuente de verdad del inventario
