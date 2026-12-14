# Spec Delta

## ADDED Requirements

### Requirement: Restricción de puertos publicados al host
El archivo `compose.yaml` SHALL vincular únicamente a `127.0.0.1` los puertos publicados al host para bases de datos, microservicios backend, `prometheus`, `grafana` y `web-app`, evitando la exposición en `0.0.0.0` de servicios internos o de observabilidad.

#### Scenario: Puertos vinculados a loopback en arranque estándar
- **WHEN** el desarrollador inicia el entorno local con `docker compose up`
- **THEN** los puertos publicados en el host escuchan exclusivamente en `127.0.0.1` y siguen permitiendo la comunicación interna entre contenedores por la red de Docker

#### Scenario: Comunicación interna mediante proxy y red Docker
- **WHEN** `web-app` proxea solicitudes a `identity-service`, `events-service` y `compras-service`, o `prometheus` recolecta métricas
- **THEN** las conexiones se resuelven por la red interna de Docker sin depender de la exposición pública en `0.0.0.0`
