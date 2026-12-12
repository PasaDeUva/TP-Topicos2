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

## Aclaraciones

Una solicitud inicial por «próximo fin de semana» hecha entre viernes y domingo puede responder `200` con `estado: "aclaracion"`, `conversacion_id` y opciones `actual`/`siguiente`. Para continuar, enviar exactamente un campo: `mensaje` o `opcion`.

```http
POST http://localhost:8003/asistente/mensajes
Content-Type: application/json
Cookie: ticket_plus_assistant_device=<cookie-recibida>

{"conversacion_id":"c7519994-5591-4a55-b83d-2a76bb7e95cf","opcion":"siguiente"}
```

La conversación pertenece al dispositivo o cuenta que la inició y vence seis horas después de su creación; la actividad no extiende ese plazo. Las aclaraciones no consumen cuota diaria.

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
