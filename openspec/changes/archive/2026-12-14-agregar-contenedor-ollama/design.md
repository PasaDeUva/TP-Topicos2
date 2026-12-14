# Design

## Context

Véase `proposal.md` para la motivación. Actualmente [compose.yaml](../../../compose.yaml) configura `compras-service` con `OLLAMA_BASE_URL=${OLLAMA_BASE_URL:-http://host.docker.internal:11434}` y `OLLAMA_MODEL=${OLLAMA_MODEL:-qwen2.5:3b}`, asumiendo una instancia de Ollama instalada en el host. Además, `backend/compras-service/app/config.py` mantiene `http://host.docker.internal:11434` como fallback fuera de Compose.

## Goals / Non-Goals

**Goals:**
- Permitir ejecutar Ollama como servicio dedicado en `compose.yaml` (`ollama`) mediante un perfil opcional (`profiles: ["ollama"]`) con almacenamiento persistente de modelos (`ollama-data`).
- Automatizar la descarga de `OLLAMA_MODEL` al levantar el perfil `ollama` cuando el modelo no exista en el volumen.
- Permitir elegir por configuración en `.env` (o CLI) entre Ollama en contenedor y Ollama local en el host sin modificar `compose.yaml`.

**Non-Goals:**
- No se modifica el cliente `OllamaClient`, los endpoints de `compras-service` ni el esquema de `AssistantIntent`.
- No se introducen otros proveedores de LLM (OpenAI, Gemini, etc.).
- No se exige configuración obligatoria de GPU en `compose.yaml`, dado que debe funcionar de forma portable en Windows, macOS y Linux.

## Decisions

1. **Servicio `ollama` dedicado con `profiles: ["ollama"]` e imagen fijada `ollama/ollama:0.40.22`**
   - Se asigna `profiles: ["ollama"]` para que `docker compose up` estándar no descargue ni ejecute el contenedor salvo que se active el perfil (`COMPOSE_PROFILES=ollama` en `.env` o `--profile ollama`).
   - Se omite `ports:` en `compose.yaml` para no exponer la API sin autenticación de Ollama en `0.0.0.0`; `compras-service` y `ollama-init` se comunican por la red interna (`http://ollama:11434`). Si hace falta depurar desde el host, se puede usar un override local ligado únicamente a `127.0.0.1:11434:11434`.
   - Se monta el volumen `ollama-data:/root/.ollama` y se define un `healthcheck` con `ollama list`.
   - *Alternativa descartada:* levantar `ollama` sin perfil siempre en `compose.yaml` o publicar `11434` en todas las interfaces. Se descarta para no consumir recursos en modo local ni exponer la API de Ollama fuera de la red interna.

2. **Servicio one-shot `ollama-init` bajo `profiles: ["ollama"]`**
   - Se agrega `ollama-init` (imagen `ollama/ollama:0.40.22` con `OLLAMA_HOST=http://ollama:11434` y `profiles: ["ollama"]`) dependiente de `ollama` (`condition: service_healthy`) para ejecutar `ollama pull ${OLLAMA_MODEL:-qwen2.5:3b}` si el modelo aún no está listado.
   - `compras-service` no bloquea su arranque esperando `ollama-init` ni depende de `ollama`, ya que `ollama` es opcional por perfil; si llega una consulta durante la primera descarga del modelo (~2 GB), `compras-service` responde `503` controlado hasta que finalice el `pull`.
   - *Alternativa descartada:* exigir `docker compose exec ollama ollama pull` manual. Se descarta porque complica la puesta en marcha del perfil contenedorizado.

3. **Selección por `.env` entre modo host y modo contenedor**
   - `compose.yaml` conserva `OLLAMA_BASE_URL: ${OLLAMA_BASE_URL:-http://host.docker.internal:11434}` para que el arranque sin perfil siga funcionando contra el host.
   - Para usar el contenedor sin pasar flags en cada comando, basta definir en `.env` `COMPOSE_PROFILES=ollama` y `OLLAMA_BASE_URL=http://ollama:11434`.

## Risks / Trade-offs

- **Olvidar alinear `COMPOSE_PROFILES` y `OLLAMA_BASE_URL` en `.env`** → Si se activa `COMPOSE_PROFILES=ollama` pero se deja `OLLAMA_BASE_URL=http://host.docker.internal:11434`, `compras-service` seguirá apuntando al host. Mitigación: documentar claramente ambos bloques de configuración en `.env.example` y `README.md`.
- **Latencia en CPU dentro de Docker Desktop (Windows/macOS)** → Sin passthrough de GPU, la inferencia de `qwen2.5:3b` corre en CPU y puede acercarse al timeout predeterminado de 60s. Mitigación: documentar `OLLAMA_TIMEOUT_SECONDS` (por ejemplo `120`) en `.env.example` y `README.md`.
- **Primera descarga de ~2 GB en `ollama-init`** → El primer arranque del perfil tardará según la conexión a internet. Mitigación: persistencia en volumen `ollama-data` para que los arranques posteriores sean inmediatos.
