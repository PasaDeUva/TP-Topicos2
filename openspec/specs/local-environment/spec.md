# Local Environment Specification

## Purpose

Proveer un entorno local reproducible para ejecutar los proyectos frontend y
backend junto con PostgreSQL, sin instalar dependencias de aplicación en el
host.

## Requirements

### Requirement: Ejecución reproducible de los servicios

El repositorio DEBE (MUST) poder iniciar el frontend, el backend y PostgreSQL
mediante un único comando de Docker Compose, sin instalar dependencias de
aplicación en el host.

#### Scenario: Levantar el entorno

- **WHEN** el desarrollador ejecuta `docker compose up --build`
- **THEN** Compose construye las imágenes e inicia los servicios `mock-app`,
  `mock-service` y `postgres`.

### Requirement: Comunicación frontend-backend

El frontend DEBE (MUST) poder consultar el endpoint de salud del backend
mediante la ruta `/api/health`.

#### Scenario: Consultar la salud del backend desde el frontend

- **WHEN** la aplicación frontend solicita `/api/health`
- **THEN** Vite redirige la solicitud al servicio `mock-service` y la interfaz
  muestra el estado recibido.

### Requirement: Disponibilidad de PostgreSQL

PostgreSQL DEBE (MUST) tener un volumen persistente y un healthcheck que
permita esperar su disponibilidad antes de iniciar el backend.

#### Scenario: Backend dependiente de la base de datos

- **WHEN** Compose inicia el entorno
- **THEN** `mock-service` espera que el healthcheck de PostgreSQL sea saludable.

### Requirement: Ejecución completa de tests backend

El entorno DEBE (MUST) ofrecer un comando que ejecute los tests de todos los
microservicios backend que contengan una carpeta `tests/`.

#### Scenario: Ejecutar la suite backend

- **WHEN** el desarrollador ejecuta `docker compose run --rm backend-tests`
- **THEN** se ejecutan los tests de cada microservicio backend encontrado.

### Requirement: Perfil opcional de Ollama contenedorizado
El entorno local de Docker Compose SHALL incluir un servicio `ollama` bajo el perfil `ollama` con volumen persistente y healthcheck, levantándose únicamente cuando dicho perfil esté activo y manteniendo el uso de `OLLAMA_BASE_URL` del entorno cuando no lo esté.

#### Scenario: Arranque estándar sin perfil de Ollama
- **WHEN** el desarrollador inicia el entorno con `docker compose up` sin activar el perfil `ollama`
- **THEN** Compose no inicia el contenedor `ollama` y `compras-service` utiliza `OLLAMA_BASE_URL` configurada en el entorno (por defecto `http://host.docker.internal:11434`).

#### Scenario: Arranque con perfil de Ollama en contenedor
- **WHEN** el desarrollador activa el perfil `ollama` mediante `COMPOSE_PROFILES=ollama` o `--profile ollama` junto con `OLLAMA_BASE_URL=http://ollama:11434`
- **THEN** Compose inicia el servicio `ollama` con su volumen persistente y `compras-service` se conecta a `http://ollama:11434`.

### Requirement: Inicialización automática del modelo en el perfil Ollama
Cuando el perfil `ollama` esté activo, el entorno local SHALL garantizar la descarga automática del modelo configurado en `OLLAMA_MODEL` dentro del volumen persistente de Ollama si no se encuentra instalado.

#### Scenario: Primer arranque del perfil sin modelo descargado
- **WHEN** el servicio `ollama` alcanza estado saludable y el modelo configurado en `OLLAMA_MODEL` no existe en el volumen
- **THEN** el servicio de inicialización descarga el modelo indicado antes de finalizar.

#### Scenario: Arranques posteriores con modelo persistido
- **WHEN** el modelo configurado en `OLLAMA_MODEL` ya se encuentra presente en el volumen persistente
- **THEN** el servicio de inicialización omite una descarga redundante y finaliza exitosamente.
