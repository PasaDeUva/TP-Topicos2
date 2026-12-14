# Tasks

## 1. Script Idempotente de Datos de Prueba

- [x] 1.1 Crear el script `backend/scripts/seed_demo.py` que autentique al administrador (`IDENTITY_ADMIN_EMAIL` / `IDENTITY_ADMIN_PASSWORD`), registre de forma idempotente 2 clientes y 3 organizadores y habilite a los 3 organizadores en `identity-service`; verificar con `ruff check` y pruebas unitarias o en Compose.
- [x] 1.2 Extender `backend/scripts/seed_demo.py` para crear eventos variados por cada organizador (distintas ciudades, fechas y modalidades `general` y `numerado`) y ejecutar compras reales con los 2 clientes dejando eventos agotados, vendidos aproximadamente a la mitad y disponibles; verificar idempotencia al ejecutarlo dos veces sin duplicar registros.

## 2. Perfiles `seed` y `test` en Docker Compose y Documentación

- [x] 2.1 Agregar `healthcheck` (`/metrics`) a `events-service` y `compras-service`, asignar `profiles: ["test"]` a `backend-tests` e `identity-test-db-init`, y definir el servicio one-shot `seed` con `profiles: ["seed"]` en `compose.yaml`; verificar con `docker compose config --services` (sin `seed` ni `backend-tests`), `docker compose --profile seed config --services` y `docker compose --profile test config --services`.
- [x] 2.2 Quitar `--no-deps` de `backend-tests` en `.githooks/pre-push` (manteniéndolo en `web-app npm test`); verificar ejecutando `docker compose down` seguido de `.githooks/pre-push` (o `docker compose run --build --rm backend-tests`) y comprobando que levanta las dependencias y pasan los tests.
- [x] 2.3 Documentar en `README.md` los 3 modos de arranque (normal limpio, `--profile seed` con credenciales de prueba y `run`/`--profile test` para pruebas); verificar ejecutando el perfil `seed` contra Compose y consultando eventos/compras en la API/web.
