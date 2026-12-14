# Proposal

## Why

La Etapa II requiere recomendaciones personalizadas de eventos basadas en preferencias explícitas o historial de compras, manteniendo el aislamiento entre cuentas y la disponibilidad vigente del catálogo.

## What Changes

- Incorporar preferencias editables de texto, lugar, rango de fechas y modalidad para ordenar recomendaciones; usar el historial de compras cuando no existan preferencias y próximos eventos disponibles cuando tampoco haya historial.
- Incorporar las vistas web mínimas de compra de una entrada, compras propias (`#mis-entradas`), edición de preferencias y visualización de recomendaciones (`#preferencias`) sobre la base web compartida.
- Ubicar las recomendaciones y preferencias en un módulo separado de `compras-service`, integrando la identidad del cliente, su historial y el catálogo descriptivo de `events-service`; véase [ADR-0016](../../../docs/adr/0016-recomendaciones-en-compras.md).
- Mantener las recomendaciones personalizadas fuera del cache descriptivo compartido.

## Capabilities

### New Capabilities

- `recomendaciones-de-eventos`: preferencias del cliente, orden de recomendaciones y comportamiento sin historial.

### Modified Capabilities

- Ninguna.

## Impact

- `compras-service`, `events-service`, Identity y el cliente web requieren integración para consultar catálogo, disponibilidad vigente, historial y preferencias.
- Se requieren pruebas de personalización, orden determinista, aislamiento entre clientes, cliente sin historial y verificación E2E multiservicio.
- Depende del catálogo descriptivo y la base web compartida definidos en `catalogo-cache` (puede desarrollarse inicialmente contra contratos simulados).
