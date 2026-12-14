# Spec Delta

## ADDED Requirements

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
