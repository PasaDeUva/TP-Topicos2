# observabilidad-metricas Specification

## Purpose

Proveer métricas HTTP agregadas de los microservicios backend para monitorear tráfico, errores y latencias en tiempo real mediante Prometheus y Grafana.

## Requirements

### Requirement: Exposición de métricas HTTP por servicio
Cada microservicio backend (`identity-service`, `events-service` y `compras-service`) DEBE (MUST) exponer un endpoint `/metrics` con métricas de solicitudes HTTP (conteo por método, ruta y código de estado, e histograma de duración).

#### Scenario: Consulta exitosa al endpoint de métricas
- **WHEN** se realiza una solicitud `GET /metrics` a cualquiera de los tres microservicios
- **THEN** el servicio responde con código `200` y métricas en formato de texto compatible con Prometheus

#### Scenario: Registro de una solicitud en métricas
- **WHEN** un cliente realiza una solicitud a un endpoint de negocio del microservicio
- **THEN** la consulta posterior a `GET /metrics` refleja el incremento del contador de solicitudes y la actualización del histograma de duración para esa ruta y código de estado

### Requirement: Compatibilidad con bitácora HTTP existente
La instrumentación de métricas HTTP NO DEBE (MUST NOT) alterar la emisión de la bitácora JSON a `stdout` ni la propagación del header `X-Correlation-Id`.

#### Scenario: Bitácora JSON intacta tras habilitar métricas
- **WHEN** se procesa una solicitud HTTP en un microservicio con métricas habilitadas
- **THEN** el servicio continúa emitiendo el registro JSON en `stdout` y retornando el header `X-Correlation-Id` en la respuesta

### Requirement: Recolección centralizada en Prometheus
El entorno Docker Compose DEBE (MUST) incluir un servicio de Prometheus configurado para recolectar periódicamente las métricas `/metrics` de `identity-service`, `events-service` y `compras-service`.

#### Scenario: Targets activos en Prometheus
- **WHEN** el stack de servicios inicia mediante Docker Compose
- **THEN** Prometheus registra como activos (`UP`) los tres microservicios backend dentro de su ciclo de recolección

### Requirement: Visualización preconfigurada en Grafana
El entorno Docker Compose DEBE (MUST) incluir un servicio de Grafana aprovisionado automáticamente con Prometheus como fuente de datos y un tablero inicial de tráfico, errores y latencia.

#### Scenario: Acceso al tablero sin configuración manual
- **WHEN** un usuario accede a la interfaz web de Grafana tras iniciar Docker Compose
- **THEN** encuentra el datasource de Prometheus conectado y un tablero disponible con paneles de RPS, tasa de errores y percentiles de latencia
