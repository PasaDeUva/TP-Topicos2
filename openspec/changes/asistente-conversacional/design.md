# Design

## Context

El catálogo descriptivo público (`GET /eventos/catalogo` en `catalogo-cache`) y las recomendaciones autenticadas (`recomendaciones`) proveen las fuentes de datos reales sobre las que opera el asistente. Este cambio incorpora la interfaz de chat `#asistente`, el endpoint `POST /asistente/mensajes`, el adaptador a Ollama y los controles de cuota diaria en Redis.

## Goals / Non-Goals

**Goals:**
- Permitir consultas conversacionales públicas basadas en el catálogo real sin inventar eventos ni disponibilidad.
- Integrar personalización autenticada manteniendo el aislamiento estricto por cuenta.
- Aplicar límites diarios atómicos y compartidos para visitantes y cuentas autenticadas.

**Non-Goals:**
- Fijar una variante de modelo o garantizar su rendimiento antes de evaluarla en el equipo de presentación.
- Incorporar colas de venta, devoluciones, pagos, compra por cantidad o búsqueda avanzada completa; la consulta por ciudad y fecha es parte de este cambio.

## Decisions

### Asistente conversacional

El asistente recibirá mensajes desde la web y utilizará el modelo para interpretar intención y criterios en un formato estructurado validado por el backend. La aplicación resolverá fechas y consultará Eventos con criterios validados; las tarjetas y enlaces se construirán con datos del catálogo, no con identificadores o hechos inventados por el modelo. El detalle consultará inventario vigente; si el chat no verifica stock, hablará de eventos encontrados, no de entradas disponibles. Véase [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).

Para «próximo fin de semana», lunes a jueves se usa el viernes a domingo inmediatamente siguiente; viernes a domingo se solicita elegir entre fin de semana en curso y siguiente. La aplicación, no el modelo, calculará rangos con zona horaria de Argentina y un reloj controlable en pruebas. El asistente residirá inicialmente en un módulo separado de `compras-service` y utilizará Ollama configurado localmente; la variante de modelo se elegirá tras probar calidad y latencia en el equipo de presentación.

El contrato inicial es `POST /asistente/mensajes`: la primera solicitud contiene `mensaje`; una aclaración contiene `conversacion_id` y `opcion`. Las respuestas normales usan `estado` (`resultados`, `aclaracion` o `sin_resultados`), `mensaje`, `opciones` y `eventos`, con referencia de conversación cuando corresponda. La conversación se vincula al visitante o cuenta correspondiente; la duración y el contrato exacto de referencias vencidas quedan pendientes.

### Acceso y límites del chat

Los visitantes pueden buscar sin acceder al historial. Las recomendaciones personalizadas requieren identidad de cliente validada y solo utilizan datos propios. El servidor aplica controles atómicos y compartidos por IP y dispositivo para tres consultas diarias de visitante, y un límite inicial configurable de 30 por cuenta autenticada; los contadores se reinician a medianoche de Argentina. Al alcanzar cualquiera de los límites anónimos se solicita iniciar sesión. El dispositivo se identifica mediante una cookie aleatoria sin datos personales; no garantiza identidad y una IP puede representar a varias personas. La extracción de IP solo confiará en proxies configurados.

Una aclaración no consume una consulta adicional y un error sin respuesta no descuenta cuota. Cuota agotada responde `429` con hora de reinicio; falla del modelo, catálogo o verificación de cuota responde `503` con reintento. Si Redis falla al comprobar la cuota, el chat no procesa la consulta. Se requiere un control adicional de ráfagas; su umbral, la contabilización atómica de reservas y reembolsos de cuota y la conservación de contadores quedan pendientes de diseño. La conversación tendrá límites de tamaño y tiempo, y no se enviarán credenciales al proveedor.

### Integración web

Sobre la base web compartida (`#catalogo`, `#eventos/:id`, `#cuenta`), se incorpora la vista `#asistente` detrás del proxy de Vite. Cada tarjeta enlaza al detalle del evento correspondiente (`#eventos/:id`).

### Alternativas

Un servicio independiente para el asistente separa despliegues y fallos, pero añade infraestructura; se podrá evaluar si el módulo crece. Usar una API externa evita ejecutar un modelo local, pero agrega dependencia de red, credenciales y condiciones del proveedor, como se detalla en el [ADR-0018](../../../docs/adr/0018-asistente-conversacional.md).

## Risks / Trade-offs

- **[IP compartida o dispositivo reiniciado]** → Informar el límite y permitir inicio de sesión; no tratar estos identificadores como identidad confiable.
- **[Modelo inaccesible o salida incorrecta]** → Validar el resultado, acotar tiempos y devolver errores claros sin inventar eventos.
- **[Fuga de datos privados]** → Restringir preferencias e historial a cuentas autenticadas y no enviar credenciales al proveedor de IA.

## Migration Plan

1. Evaluar variantes locales compatibles con Ollama en el hardware objetivo y cerrar los detalles pendientes del contrato conversacional y control de ráfagas.
2. Implementar el módulo de asistente en `compras-service`, resolución de fechas, límites atómicos en Redis e integración con recomendaciones autenticadas.
3. Incorporar la vista web `#asistente` y conectar con el catálogo y detalle reales.
4. Verificar recorridos públicos y autenticados, fallos del proveedor/Eventos/Redis y aislamiento de conversaciones. Para revertir, deshabilitar la ruta `POST /asistente/mensajes` y retirar `#asistente` de la navegación.
