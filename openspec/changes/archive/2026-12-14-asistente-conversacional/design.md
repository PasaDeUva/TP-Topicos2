# Design

## Context

El catálogo descriptivo público (`GET /eventos/catalogo` en `catalogo-cache`) y las recomendaciones autenticadas (`recomendaciones`) proveen las fuentes de datos reales sobre las que opera el asistente. Este change incorpora la interfaz `#asistente`, el endpoint `POST /asistente/mensajes` dentro de `compras-service`, un adaptador a una instancia local de Ollama y los controles de cuota diaria en Redis.

## Goals / Non-Goals

**Goals:**
- Permitir consultas conversacionales públicas basadas en el catálogo real sin inventar eventos ni disponibilidad.
- Integrar personalización autenticada manteniendo el aislamiento estricto por cuenta.
- Aplicar límites diarios atómicos y compartidos por IP, cookie de visitante y cuenta autenticada.

**Non-Goals:**
- Garantizar rendimiento fuera del hardware y la batería de pruebas evaluados.
- Incorporar colas de venta, devoluciones, pagos, compra por cantidad o búsqueda avanzada completa; la consulta por ciudad y fecha es parte de este cambio.

## Decisions

### Asistente conversacional

El asistente recibirá mensajes desde la web y usará Ollama para interpretar intención y criterios estructurados, que el backend validará antes de consultar Eventos. La URL del servicio y el modelo predeterminado se configuran por entorno. Quien levante Compose prepara Ollama y descarga los modelos; Compras se conecta a esa instancia compartida. Las tarjetas y enlaces se construyen con datos del catálogo, no con identificadores o hechos inventados por el modelo. La disponibilidad se consulta en el detalle; el chat no afirma stock no verificado. En CI se sustituye el adaptador por uno simulado. Véase [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).

Para «próximo fin de semana», lunes a jueves se usa el viernes a domingo inmediatamente siguiente; viernes a domingo se solicita elegir entre fin de semana en curso y siguiente. La aplicación, no el modelo, calculará rangos con zona horaria de Argentina y un reloj controlable en pruebas. El asistente reside en un módulo separado de `compras-service` y utiliza Ollama configurado localmente. `qwen2.5:3b` es el modelo predeterminado de la demo; `OLLAMA_MODEL` permite un override explícito.

### Configuración global del modelo

La pestaña de cuenta es visible solo para administradores activos. Compras verifica la sesión y el rol vigente antes de exponer `GET /asistente/modelos` o aceptar `PUT /asistente/modelo`. La lista proviene de Ollama y la selección global se guarda en Redis; cada consulta usa esa selección o `OLLAMA_MODEL` si no existe. El backend rechaza modelos no instalados y no invoca una selección que haya desaparecido. Al cargar la configuración, una selección obsoleta se limpia para permitir elegir otra.

El contrato inicial es `POST /asistente/mensajes`: la solicitud inicial contiene `mensaje`; una aclaración contiene `conversacion_id` y `opcion`. Las respuestas `200` contienen `estado`, `mensaje`, `opciones` y `eventos`, con `id` y `texto` en las opciones y tarjetas serializadas desde el catálogo. `429` representa cuota agotada e incluye `reinicia_en`; `503` representa indisponibilidad de Ollama, Eventos o Redis. La conversación se vincula a la cookie aleatoria del visitante o a la cuenta autenticada y vence seis horas después de su creación, sin renovación por actividad.

### Integración de recomendaciones autenticadas

El esquema interno de intención de Ollama distingue `tipo_consulta: "buscar" | "recomendar"`; este campo nunca forma parte del JSON enviado por el navegador. Para `recomendar`, el visitante recibe una indicación de iniciar sesión antes de acceder a datos privados. Con una sesión válida, el Asistente usa la identidad verificada por Compras y delega la selección al mismo caso de uso que sustenta `GET /compras/recomendaciones`; no duplica preferencias, acceso al historial ni ranking, y no hace una llamada HTTP de vuelta a `compras-service`.

El contrato propuesto para el caso de uso es `{ criterio, eventos }`, donde `criterio` es `preferencias`, `historial` o `proximos` y `eventos` usa el contrato descriptivo de Eventos (`id`, `nombre`, `descripcion`, `fecha`, `ciudad`, `provincia`, `venue`, `imagen_url`, `modalidades`). El asistente adapta `venue` a `lugar` en las tarjetas. `eventos: []` representa una recomendación sin coincidencias; los errores de autorización no revelan datos y los fallos del caso de uso liberan la reserva de cuota. Este contrato queda sujeto a revisión con la vertical de Compras cuando su implementación esté disponible.

### Acceso y límites del chat

Los visitantes pueden buscar sin acceder al historial. Las recomendaciones personalizadas requieren identidad de cliente validada y solo utilizan datos propios. El servidor mantiene contadores atómicos y compartidos por IP y cookie aleatoria para visitantes, y por cuenta autenticada; los límites iniciales son tres y 30 respuestas completadas por día, respectivamente, reiniciados a medianoche de Argentina. El límite anónimo se agota si alcanza el máximo cualquiera de sus dos contadores. Una IP puede representar a varias personas y una cookie puede borrarse; ninguno es identidad fuerte. La extracción de IP solo confiará en proxies configurados.

Solo una respuesta completada de búsqueda o recomendación consume una consulta diaria. Las aclaraciones asociadas a una consulta en curso y fallos sin respuesta no consumen cuota; un limitador de ráfagas separado permite diez solicitudes por minuto por IP y cookie anónima, ambos valores configurables. El limitador se evalúa antes de llamar a Ollama y no cambia la cuota diaria. La reserva y devolución atómica de cuota debe impedir superar el máximo bajo concurrencia. Cuota agotada responde `429` con `reinicia_en`; el límite de ráfaga responde `429` con `estado: "limite_frecuencia"`; si Redis falla al verificar o reservar cuota, se falla cerrado con `503`. La conversación tendrá límites de tamaño y tiempo y no se enviarán credenciales del usuario al modelo.

### Integración web

Sobre la base web compartida (`#catalogo`, `#eventos/:id`, `#cuenta`), se incorpora un activador persistente que abre el chat como ventana flotante sin reemplazar la ruta actual. El hash `#asistente` abre el widget para enlaces externos; se puede cerrar con el control de la ventana o con Escape. El proxy de Vite conecta con Compras. Cada tarjeta enlaza al detalle del evento correspondiente (`#eventos/:id`).

### Alternativas

Un servicio independiente para el asistente separa despliegues y fallos, pero añade infraestructura; se podrá evaluar si el módulo crece. Usar una API externa evita ejecutar un modelo local, pero agrega dependencia de red, credenciales y condiciones del proveedor, como se detalla en el [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).

## Risks / Trade-offs

- **[IP compartida o dispositivo reiniciado]** → Informar el límite y permitir inicio de sesión; no tratar estos identificadores como identidad confiable.
- **[Modelo inaccesible o salida incorrecta]** → Validar el resultado, acotar tiempos y devolver errores claros sin inventar eventos.
- **[Fuga de datos privados]** → Restringir preferencias e historial a cuentas autenticadas y no enviar credenciales al proveedor de IA.

## Migration Plan

1. Evaluar variantes locales compatibles con Ollama en el hardware objetivo, seleccionar `qwen2.5:3b` como predeterminado de la demo y cerrar los detalles pendientes del contrato conversacional y control de ráfagas.
2. Implementar el módulo de asistente en `compras-service`, resolución de fechas, límites atómicos en Redis e integración con recomendaciones autenticadas.
3. Incorporar la vista web `#asistente` y conectar con el catálogo y detalle reales.
4. Verificar recorridos públicos y autenticados, fallos del proveedor/Eventos/Redis y aislamiento de conversaciones. Para revertir, deshabilitar la ruta `POST /asistente/mensajes` y retirar `#asistente` de la navegación.
