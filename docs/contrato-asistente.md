# Contrato HTTP del asistente

El navegador y `compras-service` comparten los ejemplos JSON de `contracts/assistant/`. Las pruebas de ambos proyectos los consumen para detectar cambios incompatibles.

## Consulta inicial

```http
POST http://localhost:8003/asistente/mensajes
Content-Type: application/json

{"mensaje":"Eventos en Córdoba"}
```

La respuesta exitosa incluye `estado`, `mensaje`, `opciones` y `eventos`. Cada tarjeta contiene solo datos descriptivos del catálogo; no confirma disponibilidad.

```json
{
  "estado": "resultados",
  "mensaje": "Encontré estos eventos. Revisá el detalle para consultar disponibilidad.",
  "opciones": [],
  "eventos": [{
    "id": "event-1",
    "nombre": "Festival",
    "descripcion": null,
    "fecha": "2026-12-12T20:00:00-03:00",
    "ciudad": "Córdoba",
    "provincia": "Córdoba",
    "lugar": "Plaza Central",
    "imagen_url": null,
    "modalidades": []
  }]
}
```

El servicio establece una cookie aleatoria `ticket_plus_assistant_device` para identificar el control anónimo del dispositivo. Las llamadas posteriores deben enviarla. Las solicitudes autenticadas incluyen `Authorization: Bearer <access-token>` y usan exclusivamente la identidad validada por Compras.

## Selección del modelo Ollama

Un administrador activo puede consultar los tags instalados en la instancia local y la configuración global:

```http
GET http://localhost:8003/asistente/modelos
Authorization: Bearer <access-token>
```

```json
{
  "modelos": ["llama3.2:latest", "qwen2.5:3b"],
  "modelo_predeterminado": "qwen2.5:3b",
  "modelo_seleccionado": null
}
```

Guardar una preferencia con un modelo instalado o volver al predeterminado con `null`:

```http
PUT http://localhost:8003/asistente/modelo
Authorization: Bearer <access-token>
Content-Type: application/json

{"modelo":"llama3.2:latest"}
```

La selección se guarda globalmente y se aplica a todas las cuentas y visitantes. Si no hay selección se usa `OLLAMA_MODEL`. Un tag que ya no está instalado no se invoca; al consultar la configuración, se elimina la selección obsoleta si no cambió concurrentemente y se vuelve al predeterminado.

## Aclaraciones

Una solicitud inicial por «próximo fin de semana» hecha entre viernes y domingo puede responder `200` con `estado: "aclaracion"`, `conversacion_id` y opciones `actual`/`siguiente`. Para continuar, enviar exactamente un campo: `mensaje` o `opcion`.

```http
POST http://localhost:8003/asistente/mensajes
Content-Type: application/json
Cookie: ticket_plus_assistant_device=<cookie-recibida>

{"conversacion_id":"c7519994-5591-4a55-b83d-2a76bb7e95cf","opcion":"siguiente"}
```

La conversación pertenece al dispositivo o cuenta que la inició y vence seis horas después de su creación; la actividad no extiende ese plazo. Las aclaraciones no consumen cuota diaria.

## Recomendaciones autenticadas

El navegador no envía una ruta de recomendaciones ni un identificador de cliente al asistente. Ollama clasifica la consulta internamente como `buscar` o `recomendar`. Para `recomendar`, el visitante recibe una indicación de iniciar sesión y no se consultan preferencias ni historial. El cliente autenticado se obtiene exclusivamente del token validado por Compras.

El contrato propuesto para `GET /compras/recomendaciones` requiere una sesión válida de cliente. El endpoint aún depende de la implementación de la vertical de Compras. El Asistente y la vista `#preferencias` deben usar el mismo caso de uso dentro de `compras-service`; el Asistente no debe hacer una llamada HTTP de vuelta al propio servicio. El caso de uso recibe la identidad validada del cliente y devuelve:

```json
{
  "criterio": "preferencias",
  "eventos": [
    {
      "id": "event-1",
      "nombre": "Festival",
      "descripcion": null,
      "fecha": "2027-01-18T20:00:00-03:00",
      "ciudad": "Córdoba",
      "provincia": "Córdoba",
      "venue": "Plaza Central",
      "imagen_url": null,
      "modalidades": [
        { "id": "mod-1", "nombre": "General", "tipo": "general" }
      ]
    }
  ]
}
```

`criterio` es `preferencias`, `historial` o `proximos`; si no hay coincidencias, `eventos` es una lista vacía. Cada evento conserva el formato descriptivo de Eventos (`venue`, no inventario ni disponibilidad). El Asistente adapta `venue` a `lugar` al construir su respuesta. El ejemplo compartido está en `contracts/assistant/recommendations-response.json`.

Este contrato lo propone la vertical Asistente y se adaptará si Compras publica una forma compatible distinta. El caso de uso solo procesa al cliente autenticado que Compras valida; un cliente sin rol `cliente` activo recibe un rechazo de autorización sin datos personales. Los errores del caso de uso o del catálogo se presentan como indisponibilidad y liberan la reserva de cuota si no se completó una respuesta.

## Límites y errores

| HTTP | `estado` | Comportamiento |
|---|---|---|
| `429` | `cuota_agotada` | Incluye `reinicia_en`; el visitante puede iniciar sesión. |
| `429` | `limite_frecuencia` | Se excedieron las solicitudes por ventana; no altera la cuota diaria. |
| `503` | `no_disponible` | No se pudo usar Ollama, Eventos o Redis; no se cobra una respuesta sin completar. |
| `404` | — | La conversación no existe, venció o pertenece a otra persona; no se revela su contenido. |

Los límites iniciales son tres respuestas completadas por día para visitantes (tanto por IP como por cookie, se aplica el primero que se agota) y 30 por cuenta. La cuota se reinicia a medianoche de Argentina. El limitador separado permite diez solicitudes por ventana deslizante de 60 segundos para cada IP y cookie. Los límites, la ventana y la expiración son configurables en Compras/Compose.

## Fixtures compartidos

- `contracts/assistant/initial-request.json`
- `contracts/assistant/results-response.json`
- `contracts/assistant/weekend-clarification-response.json`
- `contracts/assistant/weekend-choice-request.json`
