# Spec Delta

## Purpose

Permitir que visitantes y clientes consulten eventos mediante una conversación en lenguaje natural sustentada en el catálogo de la plataforma.

## ADDED Requirements

### Requirement: Consulta conversacional de eventos
El sistema SHALL permitir a visitantes y clientes consultar eventos mediante un endpoint y una interfaz de chat. La interpretación de la consulta SHALL emplear un modelo de lenguaje y los resultados SHALL provenir del catálogo.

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
El sistema MUST permitir hasta tres consultas de visitante en una ventana de 24 horas y aplicar controles por IP y dispositivo. Al alcanzar el límite MUST solicitar inicio de sesión para continuar; los contadores MUST verificarse en el servidor.

#### Scenario: Cuarta consulta de visitante
- **WHEN** un visitante alcanza el límite aplicable y solicita otra consulta antes de que termine la ventana
- **THEN** el sistema no procesa la consulta y solicita iniciar sesión

#### Scenario: Ventana vencida
- **WHEN** transcurre la ventana de 24 horas del control aplicable
- **THEN** el visitante puede realizar nuevas consultas sujetas a los límites vigentes

#### Scenario: Uso concurrente
- **WHEN** varias solicitudes concurrentes compiten por la última consulta disponible de un mismo control
- **THEN** el sistema no permite superar el límite

### Requirement: Fallos del asistente
El sistema MUST informar cuando no puede interpretar la consulta o consultar el catálogo sin presentar datos inventados como resultados. Si falta un dato necesario, SHALL solicitar aclaración.

#### Scenario: Servicio no disponible
- **WHEN** el modelo o el catálogo no está disponible
- **THEN** el asistente informa que no pudo completar la consulta y permite reintentar

#### Scenario: Ciudad ambigua
- **WHEN** la ubicación indicada no permite identificar una ciudad de forma confiable
- **THEN** el asistente pide aclarar la ubicación antes de buscar
