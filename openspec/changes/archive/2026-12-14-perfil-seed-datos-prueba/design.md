# Design

## Context

Véase `proposal.md` para la motivación. Actualmente [compose.yaml](../../../compose.yaml) inicia las bases de datos vacías (salvo el usuario administrador inicial de `identity-service`) y cuenta con la imagen `backend/Dockerfile.tests` (con Python 3.12 y `httpx`) y los servicios HTTP `identity-service`, `events-service` y `compras-service`.

## Goals / Non-Goals

**Goals:**
- Ejecutar la carga de datos de prueba exclusivamente bajo el perfil `seed` (`profiles: ["seed"]`) sin afectar `docker compose up --build` estándar.
- Poblar cuentas (1 admin, 2 clientes, 3 organizadores habilitados) y eventos variados (agotados, a mitad de capacidad y disponibles) usando las APIs HTTP reales de los microservicios para respetar validaciones, hashes de contraseñas, tokens e inventario.
- Garantizar idempotencia para poder re-ejecutar el perfil `seed` sin fallos ni duplicados y sin pisar datos locales existentes.

**Non-Goals:**
- No se crean bases de datos ni volúmenes separados para el perfil `seed`: el objetivo es poder abrir `web-app` (`http://localhost:5174`) y probar directamente los datos cargados.
- No se insertan registros por SQL directo saltándose las APIs de los microservicios.
- No se borran ni resetean datos previos del usuario local.

## Decisions

1. **Separación de perfiles `seed` y `test` en `compose.yaml` y ajuste en `.githooks/pre-push`**
   - Se asigna `profiles: ["test"]` a `backend-tests` e `identity-test-db-init` para que `docker compose up --build` estándar levante solo la aplicación limpia. `docker compose run --rm ... backend-tests` (usado en `.github/workflows/ci.yml` y `.githooks/pre-push`) sigue funcionando igual porque `run` ignora `profiles` cuando se indica el servicio explícitamente.
   - En `.githooks/pre-push` se quita `--no-deps` de `backend-tests` (manteniéndolo en `web-app npm test`) para que el hook local levante automáticamente `identity-dev-db`, `events-db`, `compras-db`, `redis` e `identity-test-db-init` si estaban apagados. `.github/workflows/ci.yml` mantiene `--no-deps` porque ya levanta las dependencias en pasos explícitos previos.
   - El servicio `seed` usa `profiles: ["seed"]`, `restart: "no"` y reutiliza `backend/Dockerfile.tests` ejecutando `backend/scripts/seed_demo.py` contra `http://identity-service:8000`, `http://events-service:8000` y `http://compras-service:8000`, dependiendo de los healthchecks de los tres servicios.
   - *Alternativa descartada:* ejecutar el seed automáticamente en el entrypoint de cada microservicio o dejar `backend-tests` sin perfil. Se descarta porque ensuciaría o ralentizaría el arranque normal de desarrollo.

2. **Carga vía APIs HTTP e idempotencia por identificadores deterministas**
   - El script inicia sesión con el admin (`IDENTITY_ADMIN_EMAIL` / `IDENTITY_ADMIN_PASSWORD`), registra los 2 clientes y 3 organizadores (ignorando `409` si ya existen y verificando login), y habilita a los 3 organizadores vía `PATCH /admin/organizadores/{id}` (o equivalente en `identity-service`).
   - Para cada organizador, consulta el catálogo actual (`GET /eventos/catalogo`) y solo crea los eventos de prueba cuyo nombre aún no exista, ejecutando luego las compras necesarias en `POST /compras` con las cuentas de los 2 clientes (usando claves `Idempotency-Key` deterministas) para dejar eventos agotados (100% vendido) y eventos a la mitad (~50% vendido).
   - *Alternativa descartada:* insertar filas directo en PostgreSQL. Se descarta porque acopla el seed a esquemas internos de 3 bases distintas y omite reglas de inventario/reservas/hash.

## Risks / Trade-offs

- **Conflictos con datos previos que tengan el mismo email o nombre de evento** → Mitigación: usar emails dedicados (`cliente1@seed.local`, `organizador1@seed.local`, etc.) y nombres de eventos claramente identificables, omitiendo la creación si ya existen.
- **Healthchecks en `events-service` y `compras-service`** → Agregar `healthcheck` (`/health`) en ambos servicios beneficia también al resto de Compose sin cambiar comportamiento funcional.
