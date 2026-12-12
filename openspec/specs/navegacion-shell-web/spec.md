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

### Requirement: Rutas protegidas de creación y edición (`#editar` y `#editar/:id`)
El cliente web MUST reconocer `#editar` y `#editar/:id` como rutas protegidas de organización junto con `#organizador`, reemplazando la entrada protegida en el historial al redirigir hacia `#acceso` y conservando en memoria el destino post-login.

#### Scenario: Acceso sin sesión a creación o edición de eventos
- **WHEN** una persona sin sesión activa navega a `#organizador`, `#editar` o `#editar/:id`
- **THEN** el cliente reemplaza la entrada protegida en el historial hacia `#acceso`, conserva en memoria la ruta solicitada y vuelve a ella al completar el inicio de sesión

#### Scenario: Navegación hacia atrás después de una redirección protegida
- **WHEN** una persona sin sesión es redirigida a `#acceso` desde una ruta protegida y pulsa el botón Atrás del navegador sin iniciar sesión
- **THEN** el navegador retorna a la vista pública anterior sin reingresar en bucle a `#acceso` y descarta el destino pendiente

### Requirement: Indicador activo en navegación durante edición de eventos
El cliente web MUST mantener marcado como enlace actual (`aria-current="page"`) el ítem `Mis eventos` en la barra superior cuando el organizador navega en `#editar` o `#editar/:id`.

#### Scenario: Organizador navegando en el editor de eventos
- **WHEN** una persona autenticada con rol `organizador` habilitado accede a `#editar` o `#editar/:id`
- **THEN** el enlace `Mis eventos` en la barra superior refleja el estado de página actual

### Requirement: Verificación explícita por rol en vistas protegidas de gestión
El cliente web MUST distinguir en `#organizador`, `#editar`, `#editar/:id` y `#admin` entre verificación de permisos en curso, fallo al consultar la cuenta y ausencia del rol requerido, sin mostrar acciones operativas ni quedar bloqueado en carga indefinida.

#### Scenario: Estado transitorio mientras se verifican permisos
- **WHEN** existe una sesión autenticada y la consulta vigente de cuenta aún está en curso
- **THEN** `#organizador`, `#editar`, `#editar/:id` y `#admin` muestran estado de verificación sin exponer formularios ni falsos mensajes de rechazo

#### Scenario: Fallo al verificar permisos de cuenta en rutas protegidas
- **WHEN** existe sesión autenticada pero la consulta de cuenta falla por error de red o respuesta no `401` (como `503`)
- **THEN** el cliente finaliza el estado de carga, informa que no se pudieron verificar los permisos con una acción de reintento (`Reintentar`) y mantiene ocultos los formularios de `#organizador`, `#editar`, `#editar/:id` y `#admin` hasta confirmar el rol

#### Scenario: Cuenta sin rol organizador habilitado accede a organización
- **WHEN** una cuenta autenticada sin rol `organizador` `habilitado` (incluyendo estado `pendiente` o `deshabilitado`) navega a `#organizador`, `#editar` o `#editar/:id`
- **THEN** el cliente muestra un aviso indicando el requisito de organizador habilitado con enlaces seguros a `#cuenta` y `#catalogo`, sin renderizar alta, edición ni baja

#### Scenario: Cuenta sin rol administrador activo accede a `#admin`
- **WHEN** una cuenta autenticada sin rol `administrador` `activo` navega directamente a `#admin`
- **THEN** el cliente informa que el acceso requiere rol administrador activo con enlaces a `#cuenta` y `#catalogo`, sin renderizar administración de organizadores
