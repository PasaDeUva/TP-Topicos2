# asistente-conversacional Specification

## Purpose

Permitir que visitantes y clientes consulten eventos mediante una conversación en lenguaje natural sustentada en el catálogo de la plataforma.

## Requirements

### Requirement: Consulta conversacional de eventos
El sistema SHALL permitir a visitantes y clientes consultar eventos mediante `POST /asistente/mensajes` y una interfaz de chat flotante. La interpretación SHALL emplear el modelo Ollama global configurado para el entorno; los resultados SHALL provenir del catálogo.

#### Scenario: Consulta inicial
- **WHEN** la persona envía `{"mensaje": "..."}`
- **THEN** el asistente responde con un estado y datos construidos desde el catálogo, sin inventar eventos

#### Scenario: Servicio de modelo local
- **WHEN** el entorno local está configurado con Ollama accesible y una variante instalada
- **THEN** el backend interpreta la consulta usando esa instancia compartida del entorno

#### Scenario: Consulta por ciudad y fechas
- **WHEN** una persona pregunta por eventos en una ciudad y un intervalo de fechas identificables
- **THEN** el asistente consulta el catálogo con esos criterios y responde con los eventos coincidentes

#### Scenario: Sin resultados
- **WHEN** no hay eventos coincidentes en el catálogo
- **THEN** el asistente informa que no encontró resultados sin inventar eventos

### Requirement: Configuración global del modelo Ollama
El sistema MUST permitir únicamente a un administrador activo seleccionar un modelo instalado de Ollama para todas las consultas. Sin selección global SHALL usar el modelo predeterminado del entorno.

#### Scenario: Selección de modelo
- **WHEN** un administrador activo guarda un modelo instalado
- **THEN** el asistente lo usa para las siguientes consultas de cuentas y visitantes

#### Scenario: Intento sin permisos
- **WHEN** una persona sin rol administrador activo intenta consultar o modificar la configuración
- **THEN** el sistema rechaza la solicitud y no modifica el modelo

#### Scenario: Modelo no instalado
- **WHEN** el administrador intenta guardar un modelo que no está instalado
- **THEN** el sistema rechaza la selección y conserva la configuración anterior

#### Scenario: Modelo seleccionado ya no disponible
- **WHEN** el modelo global guardado deja de estar instalado
- **THEN** el asistente informa indisponibilidad y el administrador puede elegir otro desde la configuración

### Requirement: Aclaración de fin de semana
El sistema SHALL interpretar «próximo fin de semana» como viernes, sábado y domingo posteriores cuando la consulta se realiza de lunes a jueves. Si se consulta de viernes a domingo, MUST pedir elegir entre el fin de semana en curso y el siguiente antes de buscar.

#### Scenario: Consulta un jueves
- **WHEN** una persona consulta por el próximo fin de semana un jueves
- **THEN** el asistente utiliza el viernes, sábado y domingo inmediatamente posteriores

#### Scenario: Consulta durante el fin de semana
- **WHEN** una persona consulta por el próximo fin de semana entre viernes y domingo
- **THEN** el asistente presenta los dos intervalos con sus fechas y espera una elección

#### Scenario: Fecha explícita
- **WHEN** una persona indica una fecha o intervalo concreto sin ambigüedad
- **THEN** el asistente usa ese criterio sin pedir la aclaración de fin de semana

### Requirement: Resultados y disponibilidad
El chat SHALL presentar los eventos encontrados con nombre, fecha, ciudad, lugar, imagen cuando exista y enlace al detalle. MUST NOT afirmar disponibilidad de entradas sin verificarla; la consulta actual de inventario y la compra se realizan desde el detalle.

#### Scenario: Tarjeta de evento
- **WHEN** una consulta devuelve un evento del catálogo
- **THEN** el chat muestra una tarjeta con sus datos descriptivos y enlace al detalle, utilizando una alternativa visual si falta la imagen

#### Scenario: Disponibilidad no consultada
- **WHEN** el asistente no consultó la disponibilidad de un evento
- **THEN** indica que las entradas deben consultarse en el detalle sin afirmar que hay stock

### Requirement: Ventana flotante del asistente
La navegación compartida SHALL mantener un activador del asistente visible. El chat SHALL abrirse como ventana flotante sobre la vista actual y SHALL cerrarse sin perder la ruta visitada. La tecla Escape SHALL cerrar la ventana.

#### Scenario: Abrir y cerrar el asistente
- **WHEN** la persona activa el botón del asistente y luego lo cierra
- **THEN** la ventana aparece sobre la página actual y se cierra manteniendo esa página

#### Scenario: Cerrar con Escape
- **WHEN** la ventana del asistente está abierta y la persona presiona Escape
- **THEN** la ventana se cierra y el foco vuelve al activador

#### Scenario: Ventana en móvil
- **WHEN** el asistente se abre en una pantalla móvil
- **THEN** los mensajes, aclaraciones, tarjetas y compositor permanecen visibles y utilizables dentro del viewport

### Requirement: Personalización autenticada
El sistema MUST limitar el uso de preferencias e historial a la cuenta cliente autenticada. Las consultas de visitantes no MUST acceder a esos datos privados.

#### Scenario: Consulta personalizada
- **WHEN** un cliente autenticado solicita recomendaciones personalizadas
- **THEN** el asistente utiliza únicamente las preferencias o el historial propios según la especificación de recomendaciones

#### Scenario: Visitante solicita personalización
- **WHEN** una persona sin sesión solicita recomendaciones basadas en su historial
- **THEN** el asistente solicita inicio de sesión sin consultar datos privados

### Requirement: Límite de consultas de visitante
El sistema MUST permitir hasta tres respuestas completadas por día para visitantes, limitadas por IP y por cookie de dispositivo, y 30 por cuenta autenticada como valor inicial configurable. Los contadores MUST verificarse atómicamente en el servidor y reiniciarse a medianoche de Argentina. Si cualquiera de los límites aplicables está agotado, la solicitud no se procesa.

#### Scenario: Cuarta consulta de visitante
- **WHEN** un visitante alcanza el límite aplicable y solicita otra consulta antes de medianoche de Argentina
- **THEN** el sistema responde `429` con `estado: "cuota_agotada"`, `mensaje` y `reinicia_en`, no consulta el modelo y ofrece iniciar sesión

#### Scenario: Reinicio diario
- **WHEN** llega la medianoche de Argentina
- **THEN** se reinician los contadores diarios de visitante y cuenta autenticada

#### Scenario: Cuota de cuenta agotada
- **WHEN** una cuenta autenticada alcanza el límite configurado y solicita otra consulta
- **THEN** el sistema responde `429` con `estado: "cuota_agotada"` y `reinicia_en`, sin procesar la consulta

#### Scenario: Aclaración de una consulta
- **WHEN** una persona responde a una aclaración del asistente vinculada a su consulta
- **THEN** la aclaración no consume una consulta adicional

#### Scenario: Fallo sin respuesta
- **WHEN** ocurre un error y el asistente no puede completar una respuesta
- **THEN** no se descuenta una consulta de la cuota diaria

#### Scenario: Uso concurrente
- **WHEN** varias solicitudes concurrentes compiten por la última consulta disponible de un mismo control
- **THEN** el sistema no permite superar el límite

### Requirement: Limitación de ráfagas
El sistema MUST permitir diez solicitudes por cada ventana de sesenta segundos para cada IP y cookie de dispositivo. Ambos valores MUST ser configurables. El límite de ráfaga MUST NOT cambiar la cuota diaria.

#### Scenario: Supera el límite de ráfaga
- **WHEN** una IP o cookie envía más de diez solicitudes en sesenta segundos
- **THEN** el servidor responde `429` con `estado: "limite_frecuencia"` y no modifica la cuota diaria

### Requirement: Fallos del asistente
El sistema MUST informar cuando no puede interpretar la consulta, consultar el catálogo o verificar la cuota, sin presentar datos inventados como resultados. Si falta un dato necesario, SHALL solicitar aclaración.

#### Scenario: Servicio no disponible
- **WHEN** Ollama, Eventos o Redis no está disponible para completar la consulta o verificar la cuota
- **THEN** el asistente responde `503` con `estado: "no_disponible"` y un `mensaje` que permite reintentar; la consulta fallida no consume cuota

#### Scenario: Ciudad ambigua
- **WHEN** la ubicación indicada no permite identificar una ciudad de forma confiable
- **THEN** el asistente pide aclarar la ubicación antes de buscar

### Requirement: Contrato conversacional
El endpoint SHALL aceptar un `mensaje` inicial o una continuación con `conversacion_id` y exactamente uno de `mensaje` u `opcion`. Las respuestas exitosas SHALL incluir `estado`, `mensaje`, `opciones` y `eventos`, con tarjetas construidas desde el catálogo.

#### Scenario: Aclaración válida
- **WHEN** la persona elige una opción de aclaración para su conversación
- **THEN** el sistema procesa la elección como continuación de la consulta original

#### Scenario: Aclaración con texto
- **WHEN** la persona aporta una ubicación u otro dato solicitado para una conversación pendiente
- **THEN** el sistema interpreta la aclaración junto con la consulta original sin cobrar una respuesta adicional

#### Scenario: Respuesta con resultados
- **WHEN** la consulta encuentra eventos
- **THEN** el sistema responde `200` con `estado: "resultados"`, `mensaje`, `eventos` y las `opciones` vacías

#### Scenario: Respuesta de aclaración
- **WHEN** falta elegir entre interpretaciones posibles de la fecha
- **THEN** el sistema responde `200` con `estado: "aclaracion"`, `conversacion_id`, `mensaje` y opciones con `id` y `texto`

#### Scenario: Respuesta sin resultados
- **WHEN** la búsqueda válida no encuentra eventos
- **THEN** el sistema responde `200` con `estado: "sin_resultados"`, `mensaje` y una lista `eventos` vacía

#### Scenario: Cuota agotada
- **WHEN** el contador de IP, dispositivo o cuenta está agotado
- **THEN** el sistema responde `429` con `estado: "cuota_agotada"`, `mensaje` y `reinicia_en`; para visitantes incluye la indicación de iniciar sesión

#### Scenario: Servicio no disponible
- **WHEN** Ollama, Eventos o el almacenamiento de cuota no está disponible
- **THEN** el sistema responde `503` con `estado: "no_disponible"` y un `mensaje` que permite reintentar

### Requirement: Propiedad y expiración de conversaciones
El sistema MUST limitar cada conversación al visitante o cuenta que la inició y MUST vencerla seis horas después de su creación, sin extender el plazo por actividad.

#### Scenario: Conversación ajena
- **WHEN** una persona intenta continuar una conversación perteneciente a otra cuenta o visitante
- **THEN** el sistema rechaza el intento sin revelar el contenido

#### Scenario: Conversación expirada
- **WHEN** han transcurrido seis horas desde la creación de la conversación
- **THEN** el sistema rechaza la continuación sin revelar el contenido y solicita iniciar una consulta nueva
