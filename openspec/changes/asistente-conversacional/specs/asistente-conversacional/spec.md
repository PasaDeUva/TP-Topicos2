# Spec Delta

## Purpose

Permitir que visitantes y clientes consulten eventos mediante una conversación en lenguaje natural sustentada en el catálogo de la plataforma.

## ADDED Requirements

### Requirement: Consulta conversacional de eventos
El sistema SHALL permitir a visitantes y clientes consultar eventos mediante `POST /asistente/mensajes` y una interfaz de chat. La interpretación SHALL emplear un modelo de lenguaje local configurado en Ollama y los resultados SHALL provenir del catálogo.

#### Scenario: Consulta por ciudad y fechas
- **WHEN** una persona pregunta por eventos en una ciudad y un intervalo de fechas identificables
- **THEN** el asistente consulta el catálogo con esos criterios y responde con los eventos coincidentes

#### Scenario: Sin resultados
- **WHEN** no hay eventos coincidentes en el catálogo
- **THEN** el asistente informa que no encontró resultados sin inventar eventos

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

### Requirement: Personalización autenticada
El sistema MUST limitar el uso de preferencias e historial a la cuenta cliente autenticada. Las consultas de visitantes no MUST acceder a esos datos privados.

#### Scenario: Consulta personalizada
- **WHEN** un cliente autenticado solicita recomendaciones personalizadas
- **THEN** el asistente utiliza únicamente las preferencias o el historial propios según la especificación de recomendaciones

#### Scenario: Visitante solicita personalización
- **WHEN** una persona sin sesión solicita recomendaciones basadas en su historial
- **THEN** el asistente solicita inicio de sesión sin consultar datos privados

### Requirement: Límite de consultas de visitante
El sistema MUST permitir hasta tres consultas diarias de visitante mediante controles por IP y dispositivo, y 30 por cuenta autenticada como valor inicial configurable. Los contadores MUST verificarse en el servidor y reiniciarse a medianoche de Argentina. Al alcanzar el límite de visitante MUST solicitar inicio de sesión para continuar.

#### Scenario: Cuarta consulta de visitante
- **WHEN** un visitante alcanza el límite aplicable y solicita otra consulta antes de medianoche de Argentina
- **THEN** el sistema responde 429 con la hora de reinicio, no procesa la consulta y solicita iniciar sesión

#### Scenario: Reinicio diario
- **WHEN** llega la medianoche de Argentina
- **THEN** se reinician los contadores diarios y la persona puede consultar nuevamente sujeta a los límites vigentes

#### Scenario: Cuota de cuenta agotada
- **WHEN** una cuenta autenticada alcanza el límite configurado y solicita otra consulta
- **THEN** el sistema responde 429 con la hora de reinicio sin procesar la consulta

#### Scenario: Aclaración de una consulta
- **WHEN** una persona responde a una aclaración del asistente vinculada a su consulta
- **THEN** la aclaración no consume una consulta adicional

#### Scenario: Fallo sin respuesta
- **WHEN** ocurre un error y el asistente no puede completar una respuesta
- **THEN** no se descuenta una consulta de la cuota diaria

#### Scenario: Uso concurrente
- **WHEN** varias solicitudes concurrentes compiten por la última consulta disponible de un mismo control
- **THEN** el sistema no permite superar el límite

### Requirement: Fallos del asistente
El sistema MUST informar cuando no puede interpretar la consulta o consultar el catálogo sin presentar datos inventados como resultados. Si falta un dato necesario, SHALL solicitar aclaración.

#### Scenario: Servicio no disponible
- **WHEN** el modelo, el catálogo o el control de cuota no está disponible
- **THEN** el asistente responde 503, informa que no pudo completar la consulta y permite reintentar

#### Scenario: Ciudad ambigua
- **WHEN** la ubicación indicada no permite identificar una ciudad de forma confiable
- **THEN** el asistente pide aclarar la ubicación antes de buscar

### Requirement: Contrato conversacional
El endpoint SHALL aceptar un mensaje inicial o una opción de aclaración asociada a `conversacion_id`. Las respuestas normales SHALL incluir `estado`, `mensaje`, `opciones` y `eventos`; el estado SHALL distinguir resultados, aclaración y ausencia de resultados. El sistema MUST vincular la conversación al visitante o cuenta correspondiente.

#### Scenario: Aclaración válida
- **WHEN** la persona elige una opción de aclaración para su conversación
- **THEN** el sistema procesa la elección como continuación de la consulta original

#### Scenario: Conversación ajena
- **WHEN** una persona intenta continuar una conversación perteneciente a otra cuenta o visitante
- **THEN** el sistema rechaza el intento sin revelar el contenido
