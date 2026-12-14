# Proposal

## Why

Para probar manualmente el catálogo, el flujo de compras, el panel de organizadores, las recomendaciones y el asistente conversacional en Docker, hoy es necesario registrar cuentas, habilitar organizadores, crear eventos y simular compras a mano cada vez que se arranca con bases limpias. Agregar un perfil opcional de Docker Compose (`seed`) que ejecute un script de carga inicial permite poblar datos realistas de prueba con un solo comando, sin alterar ni pisar las bases locales cuando se ejecuta el arranque normal.

## What Changes

- Agregar un script idempotente de seed en Python (ejecutable dentro de un contenedor one-shot) que interactúe con las APIs HTTP de `identity-service`, `events-service` y `compras-service` para poblar datos de prueba:
  - **1 administrador** (utilizando o verificando la cuenta `IDENTITY_ADMIN_EMAIL` / `IDENTITY_ADMIN_PASSWORD`).
  - **2 usuarios clientes** autenticables.
  - **3 organizadores** habilitados por el administrador, cada uno con distintos eventos (en distintas ciudades, fechas y modalidades `general` y `numerado`).
  - **Estados de inventario variados:** eventos completamente agotados (mediante compras reales), eventos con aproximadamente la mitad de sus entradas vendidas por los clientes de prueba, y eventos con disponibilidad completa.
- Agregar un servicio `seed` en `compose.yaml` bajo `profiles: ["seed"]`, dependiente de que `identity-service`, `events-service` y `compras-service` estén saludables, que ejecute el script una sola vez y finalice (`restart: "no"`).
- Asignar `profiles: ["test"]` a `backend-tests` e `identity-test-db-init` en `compose.yaml` para que el arranque normal (`docker compose up --build`) levante únicamente la aplicación limpia (sin ejecutar tests ni seed ni pisar las bases locales), manteniendo compatibilidad con `docker compose run --rm ...` en CI/CD y `pre-push`.
- Quitar `--no-deps` de la ejecución de `backend-tests` en `.githooks/pre-push` (manteniéndolo en `web-app npm test`) para que el hook local sea autocontenido y levante automáticamente las bases de test y Redis si estaban apagados.
- Documentar los perfiles `seed` y `test` y las credenciales de prueba generadas en `README.md`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `local-environment`: Incorporar el perfil opcional `seed` en Docker Compose para ejecutar un script idempotente de datos de prueba (clientes, organizadores, admin y eventos en distintos estados de venta) sin afectar el arranque normal ni las bases locales.

## Impact

- Infraestructura local: `compose.yaml` (nuevo servicio one-shot `seed` con `profiles: ["seed"]`, `profiles: ["test"]` en `backend-tests` e `identity-test-db-init`, y healthcheck en `events-service` y `compras-service`) y `.githooks/pre-push`.
- Scripts de entorno: nuevo módulo/script de seed reutilizando la imagen/dependencias de backend (por ejemplo en `backend/suite-e2e-backend/` o `backend/scripts/seed.py`).
- Documentación: `README.md` (uso de `docker compose --profile seed up -d --build` y credenciales de prueba).
- Sin cambios en contratos HTTP, esquemas de base de datos ni lógica de negocio de los microservicios.
