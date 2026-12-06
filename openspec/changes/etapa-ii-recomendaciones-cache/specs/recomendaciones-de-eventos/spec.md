# Spec Delta

## Purpose

Permitir que cada cliente reciba recomendaciones de eventos basadas en sus preferencias o historial de compras.

## ADDED Requirements

### Requirement: Preferencias del cliente
El sistema SHALL permitir que un cliente autenticado consulte, configure, modifique y elimine sus propias preferencias de texto, lugar, fecha y tipo de modalidad.

#### Scenario: Configurar preferencias
- **WHEN** el cliente guarda preferencias válidas
- **THEN** puede consultarlas posteriormente y se utilizan para ordenar sus recomendaciones

#### Scenario: Eliminar preferencias
- **WHEN** el cliente elimina todas sus preferencias
- **THEN** el sistema vuelve a utilizar su historial de compras como criterio predeterminado

### Requirement: Prioridad de preferencias
Cuando existan preferencias explícitas, el sistema MUST usarlas para ordenar las recomendaciones y MUST NOT descartar un evento elegible únicamente por no coincidir con todos los criterios.

#### Scenario: Coincidencia parcial
- **WHEN** un evento elegible coincide solo con algunas preferencias
- **THEN** puede aparecer ordenado según su relevancia sin ser excluido por esa coincidencia parcial

### Requirement: Historial como criterio predeterminado
Si el cliente no configuró preferencias y tiene compras, el sistema SHALL utilizar su historial de compras para ordenar recomendaciones según los atributos disponibles de los eventos comprados.

#### Scenario: Cliente con historial y sin preferencias
- **WHEN** el cliente solicita recomendaciones sin preferencias configuradas y tiene compras
- **THEN** el sistema emplea su historial como criterio de ordenamiento

### Requirement: Recomendaciones iniciales
Si el cliente no tiene preferencias ni historial, el sistema SHALL mostrar los próximos eventos disponibles.

#### Scenario: Cliente nuevo
- **WHEN** un cliente sin preferencias ni compras solicita recomendaciones
- **THEN** recibe próximos eventos disponibles ordenados por fecha

### Requirement: Aislamiento de clientes
El sistema MUST limitar la consulta y modificación de preferencias y el uso del historial a la cuenta autenticada.

#### Scenario: Acceso a datos de otra cuenta
- **WHEN** una cuenta intenta consultar o modificar preferencias o historial de otra cuenta
- **THEN** el sistema rechaza la operación sin revelar sus datos
