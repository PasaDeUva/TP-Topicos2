# Arquitectura — Etapa II (Ticket+)

Diagrama de componentes, comunicación entre microservicios, caché, asistente conversacional con Ollama, bases de datos y observabilidad de la Etapa II.

```mermaid
flowchart LR
  User["Usuario / Navegador"] -->|"HTTP :5174"| WebApp["web-app (React + Vite)"]
  WebApp -->|"Proxy /auth, /admin"| Identity["identity-service (:8002)"]
  WebApp -->|"Proxy /eventos"| Events["events-service (:8001)"]
  WebApp -->|"Proxy /compras, /asistente"| Compras["compras-service (:8003)"]

  Compras -->|"HTTP interno (catálogo/reservas)"| Events
  Compras -->|"Verifica sesión/revocation"| Identity
  Events -->|"Verifica sesión/revocation"| Identity

  Identity --> IdentityDB[("identity_db (:5435)")]
  Events --> EventsDB[("events_db (:5433)")]
  Compras --> ComprasDB[("compras_db (:5436)")]

  Events -->|"Caché de catálogo"| Redis[("Redis (:6379)")]
  Compras -->|"Conversaciones, cuotas y modelo activo"| Redis

  Compras -->|"HTTP /api/tags, /api/chat (qwen2.5:3b)"| Ollama["Ollama (:11434) - Host o perfil ollama"]
  OllamaInit["ollama-init (perfil ollama)"] -.->|"ollama pull"| Ollama

  subgraph Observabilidad
    Prom["Prometheus (:9090)"] -->|"/metrics"| Identity
    Prom -->|"/metrics"| Events
    Prom -->|"/metrics"| Compras
    Grafana["Grafana (:3000)"] -->|"PromQL"| Prom
  end
```
