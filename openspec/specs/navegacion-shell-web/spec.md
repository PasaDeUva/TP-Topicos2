# navegacion-shell-web Specification

## Purpose

Proveer una barra de navegación adaptada por rol, un pie de página global y la iconografía de inicio y secciones en el cliente web de Ticket+, alineados con los mockups de Etapa II.

## Requirements

### Requirement: Barra de navegación principal con marca e ícono de inicio
El cliente web MUST mostrar una barra de navegación superior con la marca `Ticket+`, su ícono distintivo (`T`), el enlace al inicio (`#catalogo`), los enlaces de navegación y el acceso a cuenta o inicio de sesión.

#### Scenario: Renderizado de la marca e ícono de inicio
- **WHEN** una persona accede al cliente web en cualquier estado de sesión
- **THEN** la barra superior muestra la marca `Ticket+` con su ícono `T` enlazando a `#catalogo`

### Requirement: Enlaces de navegación según rol activo
La barra de navegación MUST adaptar los enlaces visibles y sus íconos según si la sesión está iniciada y los roles activos (`activo` o `habilitado`) de la cuenta autenticada.

#### Scenario: Visitante sin sesión
- **WHEN** no existe una sesión autenticada
- **THEN** la barra muestra únicamente el enlace `Eventos` (`#catalogo`) con su ícono de inicio y el enlace `Ingresar` (`#acceso`)

#### Scenario: Cliente autenticado
- **WHEN** la cuenta autenticada tiene el rol `cliente` activo
- **THEN** la barra muestra `Eventos` (`#catalogo`), `Recomendados` (`#preferencias`), `Mis entradas` (`#entradas`) y el enlace `Cliente · Cuenta` (`#cuenta`)

#### Scenario: Organizador autenticado
- **WHEN** la cuenta autenticada tiene el rol `organizador` habilitado
- **THEN** la barra muestra `Mis eventos` (`#organizador`) y el enlace `Organizador · Cuenta` (`#cuenta`)

#### Scenario: Administrador autenticado
- **WHEN** la cuenta autenticada tiene el rol `administrador` activo
- **THEN** la barra muestra `Administración` (`#admin`) y el enlace `Admin · Cuenta` (`#cuenta`)

### Requirement: Pie de página global
El cliente web MUST mostrar un pie de página global al final de la vista con el logotipo/ícono de inicio (`Ticket+` hacia `#catalogo`) y el texto descriptivo de la plataforma.

#### Scenario: Visualización del pie de página
- **WHEN** se renderiza la aplicación web
- **THEN** el pie de página muestra el enlace `Ticket+` hacia `#catalogo` y el texto `Eventos y entradas en un solo lugar.`
