# Arquitectura — Etapa I (Ticket+)

Diagrama de componentes, comunicación entre microservicios, bases de datos y observabilidad de la Etapa I.

```mermaid
flowchart LR
  User["Usuario / Navegador"] -->|"HTTP :5174"| WebApp["web-app (React + Vite)"]
  WebApp -->|"Proxy /auth, /admin"| Identity["identity-service (:8002)"]
  User -->|"HTTP :8001 (JWT)"| Events["events-service (:8001)"]
  User -->|"HTTP :8003 (JWT)"| Compras["compras-service (:8003)"]

  Compras -->|"HTTP interno (eventos/reservas)"| Events
  Compras -->|"Verifica sesión/revocation"| Identity
  Events -->|"Verifica sesión/revocation"| Identity

  Identity --> IdentityDB[("identity_db (:5435)")]
  Events --> EventsDB[("events_db (:5433)")]
  Compras --> ComprasDB[("compras_db (:5436)")]

  subgraph Observabilidad
    Prom["Prometheus (:9090)"] -->|"/metrics"| Identity
    Prom -->|"/metrics"| Events
    Prom -->|"/metrics"| Compras
    Grafana["Grafana (:3000)"] -->|"PromQL"| Prom
  end
```
