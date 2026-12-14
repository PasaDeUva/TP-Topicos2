# Tasks

## 1. Perfil Ollama en Docker Compose

- [x] 1.1 Agregar el servicio `ollama` con `profiles: ["ollama"]`, imagen fijada (`ollama/ollama:0.40.22`), volumen `ollama-data` y healthcheck (`ollama list`) sin exponer puertos al host en `compose.yaml`; verificar con `docker compose config` (sin el perfil, `ollama` no se incluye) y `docker compose --profile ollama config` (sí se incluye).
- [x] 1.2 Agregar el servicio one-shot `ollama-init` con `profiles: ["ollama"]` dependiente de `ollama` saludable que descargue `${OLLAMA_MODEL:-qwen2.5:3b}` solo si no existe; verificar con `docker compose --profile ollama config` y comprobando que un segundo arranque omite la descarga.
- [x] 1.3 Verificar que `compras-service` mantiene `OLLAMA_BASE_URL` configurable en `compose.yaml` (fallback `http://host.docker.internal:11434` sin perfil y `http://ollama:11434` cuando se configura con el perfil `ollama`) probando una consulta en `POST /asistente/mensajes`.

## 2. Configuración y Documentación

- [x] 2.1 Documentar en `.env.example` y `README.md` cómo elegir entre modo local y modo contenedor mediante `COMPOSE_PROFILES=ollama` y `OLLAMA_BASE_URL`, junto con `OLLAMA_MODEL` y `OLLAMA_TIMEOUT_SECONDS`; verificar que los nombres de variables coincidan con `compose.yaml`.
