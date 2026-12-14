# Proposal

## Why

Actualmente el asistente conversacional de `compras-service` depende de una instancia de Ollama instalada y ejecutándose manualmente en la máquina host (`http://host.docker.internal:11434`). Para evitar exigir una instalación local sin obligar a quienes ya usan Ollama en el host a levantar un contenedor extra, se incorpora un perfil opcional `ollama` en `compose.yaml` que permite elegir por configuración entre usar Ollama en contenedor o en el host.

## What Changes

- Agregar un servicio `ollama` en `compose.yaml` bajo `profiles: ["ollama"]`, basado en la imagen oficial `ollama/ollama` (versión fijada), con volumen persistente para modelos, healthcheck y acceso exclusivo por la red interna de Compose (sin publicar puertos en el host).
- Agregar un servicio de inicialización (`ollama-init`) bajo `profiles: ["ollama"]` que descargue automáticamente el modelo configurado (`OLLAMA_MODEL`, por defecto `qwen2.5:3b`) en el volumen persistente cuando no esté presente.
- Mantener `OLLAMA_BASE_URL` en `compose.yaml` con fallback `http://host.docker.internal:11434` para el arranque estándar sin perfil, y habilitar el modo contenedor configurando `COMPOSE_PROFILES=ollama` y `OLLAMA_BASE_URL=http://ollama:11434` en `.env` (o `--profile ollama`).
- Documentar en `.env.example` y `README.md` ambos modos de ejecución y las variables `COMPOSE_PROFILES`, `OLLAMA_BASE_URL`, `OLLAMA_MODEL` y `OLLAMA_TIMEOUT_SECONDS`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `local-environment`: Incorporar el perfil opcional `ollama` en Docker Compose con servicio contenedorizado, volumen persistente, healthcheck y descarga automática del modelo predeterminado, manteniendo el uso de Ollama en el host cuando el perfil no está activo.

## Impact

- Infraestructura local: `compose.yaml` (nuevos servicios `ollama`, `ollama-init` con `profiles: ["ollama"]` y volumen `ollama-data`).
- Configuración y documentación: `.env.example`, `README.md` y nota de actualización en `docs/adr/0018-asistente-conversacional.md` si corresponde.
- Sin cambios de contrato HTTP, esquemas de base de datos ni lógica de negocio en `compras-service` o `web-app`.
