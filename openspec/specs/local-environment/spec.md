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

### Requirement: Perfil opcional de carga inicial de datos
El entorno local de Docker Compose SHALL incluir un servicio one-shot `seed` bajo el perfil `seed` y asignar el perfil `test` a `backend-tests` e `identity-test-db-init`, de modo que el arranque estándar levante la aplicación limpia sin ejecutar pruebas ni seed y sin alterar las bases de datos locales.

#### Scenario: Arranque estándar sin perfiles seed ni test
- **WHEN** el desarrollador ejecuta `docker compose up --build` sin activar los perfiles `seed` ni `test`
- **THEN** Compose inicia únicamente los servicios de la aplicación, no ejecuta `seed` ni `backend-tests`, y conserva intactas las bases de datos locales.

#### Scenario: Arranque con perfil seed
- **WHEN** el desarrollador ejecuta `docker compose --profile seed up -d --build`
- **THEN** Compose inicia los servicios requeridos y ejecuta el servicio `seed` una vez que `identity-service`, `events-service` y `compras-service` están disponibles.

#### Scenario: Ejecución de pruebas con perfil test o comando directo
- **WHEN** el desarrollador o CI ejecuta `docker compose --profile test up --build` o `docker compose run --rm backend-tests`
- **THEN** Compose inicializa la base de test y ejecuta la suite de pruebas backend sin modificar las bases de desarrollo.

### Requirement: Conjunto de datos de prueba para demostración
El script del servicio `seed` SHALL crear de forma idempotente 1 administrador (verificando el inicial), 2 usuarios clientes, 3 organizadores habilitados y eventos variados con modalidades de entrada agotadas, vendidas aproximadamente a la mitad y disponibles completas.

#### Scenario: Carga completa de cuentas y eventos
- **WHEN** el servicio `seed` se ejecuta sobre un entorno con bases recién inicializadas
- **THEN** quedan registrados 2 clientes, 3 organizadores habilitados, 1 administrador y eventos con estados de inventario agotado, a la mitad y disponible mediante compras reales.

#### Scenario: Re-ejecución idempotente del seed
- **WHEN** el servicio `seed` vuelve a ejecutarse sobre datos ya cargados
- **THEN** omite las cuentas y eventos de prueba existentes sin duplicarlos ni eliminar otros datos creados manualmente.

### Requirement: Restricción de puertos publicados al host
El archivo `compose.yaml` SHALL vincular únicamente a `127.0.0.1` los puertos publicados al host para bases de datos, microservicios backend, `prometheus`, `grafana` y `web-app`, evitando la exposición en `0.0.0.0` de servicios internos o de observabilidad.

#### Scenario: Puertos vinculados a loopback en arranque estándar
- **WHEN** el desarrollador inicia el entorno local con `docker compose up`
- **THEN** los puertos publicados en el host escuchan exclusivamente en `127.0.0.1` y siguen permitiendo la comunicación interna entre contenedores por la red de Docker

#### Scenario: Comunicación interna mediante proxy y red Docker
- **WHEN** `web-app` proxea solicitudes a `identity-service`, `events-service` y `compras-service`, o `prometheus` recolecta métricas
- **THEN** las conexiones se resuelven por la red interna de Docker sin depender de la exposición pública en `0.0.0.0`
