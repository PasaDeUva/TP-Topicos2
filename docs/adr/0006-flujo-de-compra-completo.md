# ADR-0006: Flujo de compra completo con reserva, pago y confirmación

- Estado: Aceptado
- Fecha: 2026-11-18
- Actualizado: 2026-12-02

## Contexto

La compra de entradas cruza `compras-service` y `events-service`, con integración futura a `payment-service`. El flujo objetivo completo es:

1. El cliente envía `POST /compras` a `compras-service`.
2. `compras-service` pide a `events-service` reservar entradas.
3. `events-service` confirma la reserva.
4. `compras-service` crea el pago en `payment-service` *(follow-up)*.
5. `payment-service` informa que el pago fue aprobado *(follow-up)*.
6. `compras-service` pide a `events-service` confirmar la compra.

Hay dos modalidades: `general` (controlada por cupo) y `numerado` (controlada por sectores y asientos individuales). Tras la etapa inicial de registro simple ([ADR-0005](0005-compras-consulta-eventos-e-idempotencia.md)), este ADR fija el marco de orquestación del flujo de compra para ambas modalidades, alineado con el modelo de inventario ([ADR-0007](0007-modelo-inventario-asientos-y-tarifas.md)), el control de concurrencia y TTL ([ADR-0008](0008-control-de-concurrencia-y-ttl-reservas.md)) y la identidad autenticada ([ADR-0013](0013-identidad-en-eventos-y-compras.md)).

En la etapa actual (sin `payment-service`), `compras-service` valida la sesión del cliente contra `identity-service` y orquesta directamente `reservar -> confirmar` (o `liberar` ante fallo) sobre `events-service` para **1 entrada o asiento por compra**. La integración con `payment-service` y la compra por cantidad quedan explícitamente como *follow-ups* fuera del alcance actual.

## Flujos de compra

> **Nota de alcance:** Los diagramas siguientes muestran el flujo objetivo completo incluyendo `payment-service`. Mientras `payment-service` permanezca como *follow-up*, `compras-service` omite los pasos de pago (pasos 4-5 del flujo principal y ramas D/E) y pasa directamente de la reserva a la confirmación en `events-service`, ejecutando la compensación (`Liberar reserva`) si la confirmación falla.

### Flujo principal

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant CS as compras-service
    participant ES as events-service
    participant PS as payment-service

    C->>CS: POST /compras (Idempotency-Key)
    CS->>ES: Reservar entradas
    ES-->>CS: Reserva OK (reserva_id)
    CS->>PS: Crear pago
    PS-->>CS: Pago aprobado
    CS->>ES: Confirmar compra (reserva_id)
    ES-->>CS: Compra confirmada
    CS-->>C: 201 Created (compra confirmada)
```

### Fallas y flujos alternativos

#### A. Evento inactivo o modalidad no válida

Se rechaza antes de reservar. No hay reserva ni pago.

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant CS as compras-service
    participant ES as events-service

    C->>CS: POST /compras
    CS->>ES: Consultar evento y modalidad
    ES-->>CS: Evento inactivo o modalidad no disponible
    CS-->>C: 409 Conflict (sin reserva ni pago)
```

#### B. Sin disponibilidad en cupo o asientos

`events-service` rechaza la reserva. No se cobra.

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant CS as compras-service
    participant ES as events-service

    C->>CS: POST /compras
    CS->>ES: Reservar entradas
    ES-->>CS: Sin disponibilidad
    CS-->>C: 409 Conflict (sin reserva ni pago)
```

#### C. `events-service` no responde en la reserva

Se responde 503 y no se inicia el pago.

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant CS as compras-service
    participant ES as events-service

    C->>CS: POST /compras
    CS->>ES: Reservar entradas
    Note over CS,ES: Timeout o error 5xx
    CS-->>C: 503 Service Unavailable (sin pago)
```

#### D. Pago rechazado

La reserva se libera en `events-service`.

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant CS as compras-service
    participant ES as events-service
    participant PS as payment-service

    C->>CS: POST /compras (Idempotency-Key)
    CS->>ES: Reservar entradas
    ES-->>CS: Reserva OK (reserva_id)
    CS->>PS: Crear pago
    PS-->>CS: Pago rechazado
    CS->>ES: Liberar reserva (reserva_id)
    ES-->>CS: Reserva liberada
    CS-->>C: 402 Payment Required (compra cancelada)
```

#### E. Pago sin respuesta (estado desconocido)

`compras-service` no sabe si se cobró. No libera la reserva a ciegas. Consulta el estado del pago con la misma clave y, si sigue sin resolverse, deja la compra pendiente hasta el TTL.

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant CS as compras-service
    participant ES as events-service
    participant PS as payment-service

    C->>CS: POST /compras (Idempotency-Key)
    CS->>ES: Reservar entradas
    ES-->>CS: Reserva OK (reserva_id)
    CS->>PS: Crear pago
    Note over CS,PS: Timeout sin respuesta
    CS->>PS: Consultar estado del pago (misma clave)
    alt Pago aprobado
        PS-->>CS: Aprobado
        CS->>ES: Confirmar compra (reserva_id)
        ES-->>CS: Compra confirmada
        CS-->>C: 201 Created
    else Pago rechazado
        PS-->>CS: Rechazado
        CS->>ES: Liberar reserva (reserva_id)
        CS-->>C: 402 Payment Required
    else Sigue sin respuesta
        CS-->>C: 202 Accepted (compra pendiente)
        Note over CS,ES: La reserva expira por TTL si no se resuelve
    end
```

#### F. Confirmación falla después de un pago aprobado

El dinero ya se cobró, así que no se libera la reserva. La compra queda pendiente de reintento.

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant CS as compras-service
    participant ES as events-service
    participant PS as payment-service

    CS->>PS: Crear pago
    PS-->>CS: Pago aprobado
    CS->>ES: Confirmar compra (reserva_id)
    Note over CS,ES: Timeout o error 5xx
    CS-->>C: 202 Accepted (pago aprobado, confirmación pendiente)
    loop Reintentos con misma clave
        CS->>ES: Confirmar compra (reserva_id)
    end
```

#### G. Reintento del cliente con la misma `Idempotency-Key`

No se reserva, cobra ni confirma de nuevo. Se devuelve el estado actual de la compra.

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente
    participant CS as compras-service

    C->>CS: POST /compras (misma Idempotency-Key)
    alt Compra ya registrada
        CS-->>C: 200 OK (compra existente, sin nuevos pasos)
    else Compra en curso
        CS-->>C: 409 Conflict (solicitud en proceso)
    end
```

#### H. Falla la liberación de la reserva

La compensación se reintenta con la misma clave. Si no se completa, la reserva expira por TTL.

```mermaid
sequenceDiagram
    autonumber
    participant CS as compras-service
    participant ES as events-service

    CS->>ES: Liberar reserva (reserva_id)
    Note over CS,ES: Timeout o error 5xx
    loop Reintentos
        CS->>ES: Liberar reserva (reserva_id)
    end
    Note over ES: Si no se libera, la reserva expira por TTL
```

## Decisión

1. **Orquestación desde `compras-service`:** `compras-service` coordina el flujo tras autenticar al cliente con `identity-service` ([ADR-0013](0013-identidad-en-eventos-y-compras.md)). `events-service` (y `payment-service` en el *follow-up*) no llaman a `compras-service`. `compras-service` es el único servicio que conoce el estado global de la compra.
2. **Reserva antes del pago/confirmación:** `events-service` reserva la entrada antes de cobrar (en el flujo completo) o confirmar. Así no se cobra ni se registra una compra por entradas que no se pueden entregar.
3. **Confirmación posterior:** `events-service` convierte la reserva en venta (`confirmada`) solo cuando `compras-service` solicita la confirmación (tras aprobarse el pago en el flujo completo).
4. **Idempotencia en cada paso:** `POST /compras` exige `Idempotency-Key` único por `(cliente_id, idempotency_key)` y cada llamada de reserva hacia `events-service` propaga la clave de idempotencia (y `X-Correlation-Id`), de modo que un reintento no reserva, cobra ni confirma dos veces.
5. **Modalidad como parámetro de la reserva:** la modalidad `general` reserva sobre el cupo de la modalidad; la modalidad `numerado` requiere un `asiento_id` concreto (prohibido en `general`). Actualmente cada compra corresponde a **1 entrada o asiento**.
6. **Compensación:** si el pago falla o se rechaza (en el *follow-up* de pagos) o si falla la confirmación en `events-service`, `compras-service` libera la reserva en `events-service` (`DELETE .../reservas/{reserva_id}`). Si la confirmación falla después de un pago aprobado (cuando exista `payment-service`), `compras-service` queda pendiente de reintento sin liberar la reserva.
7. **Unicidad de venta por concurrencia:** `events-service` es el único responsable de que una entrada o asiento no se venda dos veces, aunque varios clientes compitan por el mismo recurso. `compras-service` propaga los conflictos `409 Conflict` sin persistir la compra.

### Concurrencia

El control de concurrencia, el modelo de datos y el TTL se rigen por lo definido en [ADR-0007](0007-modelo-inventario-asientos-y-tarifas.md) y [ADR-0008](0008-control-de-concurrencia-y-ttl-reservas.md):

- **Entradas generales (cupo):** `events-service` serializa la reserva por fila de modalidad mediante `SELECT id, cupo FROM modalidades WHERE id = :modalidad_id FOR UPDATE` y calcula atómicamente las reservas vigentes (`estado = 'confirmada' OR (estado = 'activa' AND expira_en > NOW())`). Si `ocupadas >= cupo`, responde `409 Conflict` sin sobreventa.
- **Entradas numeradas (asiento):** `events-service` ejecuta liberación perezosa con orden canónico de locks (`reservas` vencidas y luego `asientos`) y asigna el asiento con actualización condicional atómica (`UPDATE asientos SET estado = 'reservado' WHERE id = :asiento_id AND estado = 'libre'`), respaldada por unicidad `(sector_id, fila, numero)` en `asientos`. Si no afecta filas (y no aplica reconciliación por `Idempotency-Key`), responde `409 Conflict`.
- **Idempotencia en `POST .../reservas`:** unicidad global por `idempotency_key` en `reservas` con aislamiento por *savepoint* para reconciliar reintentos concurrentes sin doble consumo de inventario ([ADR-0008](0008-control-de-concurrencia-y-ttl-reservas.md)).

### Entradas numeradas

- Cada asiento tiene estado `libre`, `reservado` o `vendido` ([ADR-0007](0007-modelo-inventario-asientos-y-tarifas.md)). El estado `liberada` pertenece a la entidad `reservas` (`activa`, `confirmada`, `liberada`); al liberarse o vencer una reserva, el asiento vuelve a `libre`.
- Toda reserva nace con un TTL de 10 minutos (configurable vía `RESERVA_TTL_MINUTES`) y se recupera mediante liberación perezosa al consultar disponibilidad o intentar reservar ([ADR-0008](0008-control-de-concurrencia-y-ttl-reservas.md)).
- En la etapa actual, una compra numerada referencia exactamente **1 asiento concreto** (`asiento_id`).
- Un conflicto de asiento responde `409 Conflict`, igual que el caso B del flujo.

## Follow-ups (fuera de alcance actual)

Los siguientes puntos forman parte del flujo objetivo pero quedan explícitamente **fuera de alcance** de la etapa actual y se abordarán en sus propios *changes* / ADRs:

- **Integración con `payment-service`:** contrato de pagos, resultado síncrono o asíncrono, respuestas `402 Payment Required` / `202 Accepted` y estados intermedios de compra (`pendiente`, `reservada`, `pagada`, `confirmada`, `cancelada`).
- **Compra por cantidad y múltiples asientos:** permitir `n` entradas generales o varios asientos concretos hasta un límite `X` por compra (incluyendo definición del alcance de `X`, reserva atómica del conjunto e idempotencia sobre la compra completa).
- **Comunicación asíncrona (Etapa III):** migrar las llamadas síncronas del flujo a Transactional Outbox y eventos (incluida la confirmación de pago).
- **Devoluciones y colas de venta (Etapa III):** reversión de compras confirmadas y colas virtuales si el volumen lo exige.

## Consecuencias

### Positivas

- `events-service` es la única fuente de verdad de cupos, asientos y reservas.
- Un fallo en confirmación o un futuro pago rechazado no deja entradas vendidas.
- Ambas modalidades (`general` y `numerado`) comparten el mismo flujo de orquestación.

### Negativas

- El flujo orquestado tiene más pasos y puntos de fallo parcial que el registro inicial.
- La compensación (`DELETE .../reservas/{reserva_id}`) puede fallar por red; en ese caso, la reserva queda bloqueada hasta cumplir su TTL de 10 minutos y recuperarse por liberación perezosa ([ADR-0008](0008-control-de-concurrencia-y-ttl-reservas.md)).
- La orquestación síncrona encadena llamadas HTTP en el camino crítico (`CS -> ES` reserva y confirmación, más `CS -> PS` cuando se integre pagos). Es la base funcional de la Etapa I; la transición a un esquema asíncrono con Transactional Outbox y eventos queda planificada para la Etapa III.

## Alternativas consideradas

- **Cobrar antes de reservar:** se descarta porque obliga a devolver dinero cuando la reserva falla.
- **Coreografía sin orquestador:** se descarta porque reparte el estado de la compra entre tres servicios y dificulta saber en qué paso quedó.
- **Un único servicio para compra y reserva:** se descarta porque la reserva es parte del catálogo y el stock de `events-service` ([ADR-0003](0003-servicio-eventos-e-inventario.md)).
