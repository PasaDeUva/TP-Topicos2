# Ticket+ (`TP-Topicos2`)

**Ticket+** es una plataforma web de venta y gestión de entradas para eventos basada en una arquitectura de microservicios. El proyecto se desarrolla con un enfoque **spec-driven**: primero se documenta el comportamiento esperado y después se implementa.

---

## Tecnologías

- **Backend:** Python 3.12, FastAPI 0.115, SQLAlchemy 2.0 (`asyncio` en Events y Compras, síncrono en Identity; `psycopg` v3), Alembic 1.14, Pydantic v2.
- **Bases de datos & Caché:** PostgreSQL 16 (instancias y bases de datos aisladas por servicio: cuentas/sesiones, eventos/inventario y compras/preferencias) y Redis 7 (caché de catálogo, estado conversacional, cuotas y modelo activo del asistente).
- **Frontend:** React 19, TypeScript, Vite, CSS personalizado (`styles.css`).
- **Asistente Conversacional (IA):** Ollama (instancia local en el host o contenedorizada con perfil `ollama`, modelo predeterminado `qwen2.5:3b`).
- **Observabilidad:** Prometheus y Grafana (métricas HTTP por microservicio).
- **Seguridad & Autenticación:** Claves asimétricas RSA (JWT RS256), cookies de sesión `HttpOnly` con protección CSRF (`SameSite=Strict`), rotación de tokens, revocación centralizada en Identity, *rate limiting* en autenticación y credenciales servicio-a-servicio (`X-Service-Id` / `X-Service-Token`) para verificación de sesiones y reservas.
- **Infraestructura:** Docker & Docker Compose (puertos en host restringidos a `127.0.0.1`).
- **Especificaciones:** OpenSpec en Markdown y ADRs.
- **Testing & Calidad:** Pytest, Vitest, Playwright, Ruff, ESLint, TypeScript (`tsc --noEmit`).

---

## Arquitectura y Servicios

El repositorio está estructurado como un monorepo que contiene tanto las aplicaciones frontend como los microservicios backend:

```text
TP-Topicos2/
├── backend/
│   ├── identity-service/   # Cuentas, roles, autenticación JWT/cookies, rate limiting y revocación
│   ├── events-service/     # Catálogo con caché Redis, modalidades, inventario y reservas autenticadas
│   ├── compras-service/    # Compras idempotentes, preferencias/recomendaciones y asistente (/asistente)
│   ├── scripts/            # Script idempotente de carga de datos demo (seed_demo.py)
│   └── suite-e2e-backend/  # Pruebas E2E multiservicio (Identity + Events + Compras)
├── frontend/
│   └── web-app/            # Aplicación web principal (catálogo, compras, recomendaciones, asistente y admin)
├── contracts/              # Contratos HTTP JSON compartidos (asistente y recomendaciones)
├── observability/          # Configuración de Prometheus, tableros Grafana y verify_compose.py
├── docs/                   # Documentación técnica, consigna, glosario y ADRs
└── openspec/               # Especificaciones OpenSpec (specs vigentes, cambios y archivo)
```

### Mapa de Microservicios y Puertos en Desarrollo

| Servicio / Contenedor | Puerto Host (`127.0.0.1`) | Descripción | Base de datos / Persistencia |
|---|---|---|---|
| `identity-service` | `8002` | Autenticación, registro, *rate limiting*, roles y sesiones web | `identity_db` (puerto `5435`) |
| `events-service` | `8001` | Catálogo de eventos, modalidades, sectores, asientos y reservas | `events_db` (puerto `5433`) y `redis` |
| `compras-service` | `8003` | Compras con idempotencia, preferencias/recomendaciones y asistente (`/asistente`) | `compras_db` (puerto `5436`) y `redis` |
| `web-app` | `5174` | Aplicación web (React + Vite) con proxy mismo origen para APIs | N/A |
| `redis` | Interno (`6379`) | Caché de catálogo, conversaciones, cuotas y modelo activo del asistente | Volumen `redis-data` |
| `ollama` *(perfil `ollama`)* | Interno (`11434`) | Motor LLM local en contenedor para el asistente (junto con `ollama-init`) | Volumen `ollama-data` |
| `prometheus` | `9090` | Recolección de métricas HTTP de los microservicios | Volumen `prometheus-data` |
| `grafana` | `3000` | Visualización de tableros de métricas HTTP | Volumen `grafana-data` |

> **Nota:** Todos los puertos publicados en el host están restringidos a `127.0.0.1` (solo acceso local) y son parametrizables mediante variables de entorno (ver `.env.example`).

Ver también los diagramas de arquitectura: [Etapa I](docs/arquitectura-etapa-1.md) y [Etapa II](docs/arquitectura-etapa-2.md).

---

## Entorno Local con Docker

El entorno local se ejecuta con Docker Compose y no requiere instalar dependencias de frontend o backend en la máquina host. Los comandos son idénticos en Windows, macOS y Linux.

### Requisitos Previos

El entorno requiere **Docker Compose v2** (subcomando `docker compose`, no `docker-compose` v1; probado desde `v2.18.1+`), ya que utiliza `profiles`, condiciones de salud en `depends_on` y `--wait`:

- **Windows y macOS:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) con Docker Compose v2 (`v2.18.1+`).
- **Linux:** [Docker Engine](https://docs.docker.com/engine/install/) con el plugin Docker Compose v2 (`docker-compose-plugin`, `v2.18.1+`).

### Configuración de Variables de Entorno

Copiar el archivo de plantilla `.env.example` a `.env`:

```bash
cp .env.example .env
```

*(En Windows PowerShell: `Copy-Item .env.example .env`)*

El archivo `.env.example` incluye valores por defecto listos para desarrollo local: credenciales iniciales de administrador (`admin@example.com` / `local-admin-password`) y Grafana (`admin` / `local-grafana-password`), secreto CSRF, parámetros de *rate limiting* (`AUTH_RATE_LIMIT_*`), tokens servicio-a-servicio (Identity y reservas en Events) y configuración de Ollama.

### Iniciar todos los servicios

```bash
docker compose up --build
```

O en segundo plano:

```bash
docker compose up -d --build
```

> **Nota sobre Ollama:** Con la configuración predeterminada de `.env.example`, estos comandos **no** levantan un contenedor de Ollama; `compras-service` apunta a Ollama corriendo en tu máquina host (`http://host.docker.internal:11434`). Si querés levantar Ollama también en contenedor, configurá `COMPOSE_PROFILES=ollama` y `OLLAMA_BASE_URL=http://ollama:11434` en `.env`, o ejecutá `docker compose --profile ollama up -d --build` (con `OLLAMA_BASE_URL=http://ollama:11434`).

### Modos de arranque (limpio, seed de prueba y tests)

- **Modo normal (aplicación limpia):** `docker compose up -d --build` levanta solo los servicios de la plataforma sin ejecutar tests ni modificar tus bases locales.
- **Modo con datos de prueba (perfil `seed`):** `docker compose --profile seed up -d --build` ejecuta el script idempotente `backend/scripts/seed_demo.py` una vez que los servicios están saludables, sin pisar datos previos en las bases locales. Carga:
  - **1 admin:** `admin@example.com` / `local-admin-password` (o el definido en `.env`)
  - **2 clientes:** `cliente1@example.com`, `cliente2@example.com` (contraseña `seed-password-123`)
  - **3 organizadores habilitados:** `organizador1@example.com`, `organizador2@example.com`, `organizador3@example.com` (contraseña `seed-password-123`)
  - **6 eventos variados:** 2 agotados, 2 vendidos aproximadamente a la mitad y 2 disponibles completos (en modalidades `general` y `numerado`).
  - **Cargar el seed con el entorno ya levantado:** si ya iniciaste con `docker compose up -d --build`, no hace falta apagar nada; ejecutá `docker compose --profile seed run --rm seed` para cargar los datos contra los servicios activos y eliminar ese contenedor temporal al terminar. (Si arrancás desde cero junto con Ollama en contenedor, usá `docker compose --profile ollama --profile seed up -d --build`).
- **Modo de pruebas (perfil `test`):** `docker compose run --build --rm backend-tests` inicializa y usa las bases aisladas `*_test` (y Redis DB `15`) sin afectar las bases de desarrollo `*_db`.

### URLs y Documentación Interactiva

- **Aplicación Web:** <http://localhost:5174>
- **Identity API (Swagger UI):** <http://localhost:8002/docs>
- **Events API (Swagger UI):** <http://localhost:8001/docs>
- **Compras API (Swagger UI):** <http://localhost:8003/docs>

### Observabilidad y Métricas (Prometheus + Grafana)

Al levantar el entorno con Docker Compose se habilitan automáticamente la recolección y visualización de métricas HTTP:

- **Grafana (tableros):** <http://localhost:3000> (solo local). Usa `GRAFANA_ADMIN_USER` y `GRAFANA_ADMIN_PASSWORD` configurados en `.env` (`admin` / `local-grafana-password` en `.env.example`); el contenedor falla al iniciar si la contraseña queda vacía o igual a `admin`. Incluye el datasource de Prometheus y el tablero preconfigurado **Ticket+ - Métricas HTTP Microservicios** (RPS, errores `4xx`/`5xx` y latencias `p50`/`p95`/`p99`).
- **Prometheus (targets y consultas):** <http://localhost:9090/targets> para verificar que `identity-service`, `events-service` y `compras-service` figuren en estado `UP`.
- **Endpoints `/metrics` crudos:**
  - Identity Service: <http://localhost:8002/metrics>
  - Events Service: <http://localhost:8001/metrics>
  - Compras Service: <http://localhost:8003/metrics>

Grafana aplica la contraseña configurada solo al crear el usuario administrador por primera vez. Si ya existe el volumen `grafana-data`, cambiar la variable no modifica la contraseña existente; usá el procedimiento de recuperación de Grafana para actualizarla. Las solicitudes a `/health` y `/metrics` no se incluyen en las métricas HTTP del tablero.

Para verificar automáticamente la integración de observabilidad, con Docker en ejecución:

```bash
python observability/verify_compose.py
```

La verificación usa una copia temporal, puertos y volúmenes aislados y credenciales de prueba. Comprueba el rechazo de contraseñas inválidas, la exposición local de Grafana, el tablero aprovisionado y las métricas recolectadas a través del datasource. Al terminar elimina los recursos temporales de su proyecto Compose.

### Iniciar servicios individuales

Para levantar un microservicio específico junto con su base de datos dependiente:

```bash
# Iniciar Identity Service
docker compose up -d --build --wait identity-service

# Iniciar Events Service
docker compose up -d --build --wait events-service

# Iniciar Compras Service
docker compose up -d --build --wait compras-service

# Iniciar Web App
docker compose up -d --build --wait web-app

# Iniciar Ollama en contenedor e inicializar el modelo (perfil ollama)
docker compose --profile ollama up -d ollama ollama-init
```

Cada servicio ejecuta automáticamente sus migraciones de base de datos pendientes (`alembic upgrade head`) al arrancar el contenedor.

### Asistente Conversacional (Ollama)

El asistente de `compras-service` utiliza Ollama para interpretar consultas. Podés elegir entre dos modos mediante configuración en `.env` (ver `.env.example`):

- **Modo local (predeterminado, sin perfil):** requiere tener Ollama instalado en la máquina host y el modelo descargado (`ollama pull qwen2.5:3b`). `compras-service` usa `OLLAMA_BASE_URL=http://host.docker.internal:11434`.
- **Modo contenedor (perfil `ollama`):** evita instalar Ollama en el host. Configurá en `.env`:
  ```env
  COMPOSE_PROFILES=ollama
  OLLAMA_BASE_URL=http://ollama:11434
  OLLAMA_TIMEOUT_SECONDS=120
  ```
  *(O ejecutá `docker compose --profile ollama up -d` con `OLLAMA_BASE_URL=http://ollama:11434`)*. Al iniciar el perfil, `ollama-init` descarga automáticamente el modelo indicado en `OLLAMA_MODEL` (por defecto `qwen2.5:3b`) en el volumen persistente `ollama-data` si aún no existe. El servicio `ollama` solo escucha en la red interna de Compose sin publicar puertos al host (si necesitás depurarlo desde el host, usá un override local ligado únicamente a `127.0.0.1:11434:11434`). En Docker Desktop sin passthrough de GPU, el modelo corre en CPU, por lo que se recomienda subir `OLLAMA_TIMEOUT_SECONDS` (por ejemplo a `120`).

### Detener el entorno

Para detener los contenedores conservando las bases de datos y las claves criptográficas:

```bash
docker compose down
```

Para detener y eliminar volúmenes asociados:

```bash
docker compose down -v
```

---

## Contribución y Desarrollo

Toda la información sobre el flujo de trabajo de desarrollo se encuentra centralizada en **[CONTRIBUTE.md](CONTRIBUTE.md)**:

- **Estrategia de ramas (Git Flow):** Uso de ramas `feature/*`, `bugfix/*`, `release/*` y `hotfix/*`, reglas de protección y Pull Requests.
- **Desarrollo Spec-Driven (OpenSpec):** Cómo documentar, proponer y sincronizar especificaciones (`/opsx-*`).
- **Convención de commits:** Reglas de [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) y activación de los hooks de pre-commit (`git config core.hooksPath .githooks`).
- **Validación y Tests locales:** Comandos para ejecutar las suites de pruebas de backend (`backend-tests`), linters (`Ruff`, `ESLint`), scripts `verify_compose.py`, suite E2E de backend (`suite-e2e-backend`) y pruebas E2E con Playwright.
- **Pipeline de CI:** Explicación de los checks obligatorios ejecutados en GitHub Actions antes de cada merge.

Consultá **[CONTRIBUTE.md](CONTRIBUTE.md)** antes de realizar y enviar cambios al repositorio.

---

## Agentes de IA Soportados

El repositorio cuenta con configuraciones y sincronización automática de skills y workflows para:

- **Antigravity:** `.agents/skills/` y `.agents/workflows/`
- **OpenCode:** `.opencode/skills/` y `.opencode/commands/`
- **GitHub Copilot en VS Code:** `.github/skills/` y `.github/prompts/`

---

## Documentación Técnica

- [Diagrama de Arquitectura (Etapa I)](docs/arquitectura-etapa-1.md)
- [Diagrama de Arquitectura (Etapa II)](docs/arquitectura-etapa-2.md)
- [Consigna del trabajo práctico](docs/assignment/Trabajo-final-de-Tpicos-II---2026.pdf)
- [Guía de Contribución](CONTRIBUTE.md)
- [Cómo trabajar con OpenSpec](docs/openspec.md)
- [Desarrollo local y configuración del IDE](docs/local-development.md)
- [Glosario de términos de la plataforma](docs/glosario.md)
- [Contrato HTTP del asistente](docs/contrato-asistente.md)
- [Opciones de modelos para el asistente](docs/modelos-asistente.md)
- [Decisiones arquitectónicas (ADRs)](docs/adr/README.md)
- [Estrategia de CI/CD y Hooks](docs/ci-cd.md)
- [Documentación de Backend](backend/README.md)
  - [Identity Service](backend/identity-service/README.md)
  - [Events Service](backend/events-service/README.md)
  - [Compras Service](backend/compras-service/README.md)
- [Documentación de Web App](frontend/web-app/README.md)

---

## Autores

- **Acosta Santiago** - 📧 [jorge.santiago.acosta@gmail.com](mailto:jorge.santiago.acosta@gmail.com)
- **Valoni Mercedes** - 📧 [valonimercedes@gmail.com](mailto:valonimercedes@gmail.com)
- **Rodrigo Ignacio Romero** - 📧 [rodrigoignacio932@gmail.com](mailto:rodrigoignacio932@gmail.com)
