# ADR-0018: Asistente conversacional para eventos

- Estado: Aceptado
- Fecha: 2026-12-10

## Contexto

La Etapa II incorporará consultas en lenguaje natural sobre eventos y recomendaciones personalizadas. El catálogo y la disponibilidad pertenecen a Eventos; las preferencias y el historial pertenecen a Compras. El asistente debe ofrecer información del sistema sin inventar eventos ni exponer datos de otras cuentas.

## Decisión

Se implementará un módulo de asistente separado dentro de `compras-service`, con endpoint público `POST /asistente/mensajes`. Interpretará la intención con un modelo de lenguaje local ejecutado por Ollama en el entorno Docker Compose de la presentación, validará sus resultados estructurados y consultará los servicios responsables antes de responder. Las tarjetas y enlaces se construyen a partir de eventos reales. El historial y las preferencias solo se utilizan para la cuenta autenticada. La búsqueda por ciudad y fecha estará disponible para visitantes con límites de uso.

Las conversaciones se conservarán en el Redis compartido del entorno por un máximo absoluto de seis horas desde su creación. La actividad posterior no extenderá el vencimiento. Los visitantes podrán completar hasta tres respuestas por día, con controles independientes por IP y cookie anónima; una aclaración asociada a una consulta en curso y los errores sin respuesta no consumirán una respuesta adicional. Además, cada IP y cookie podrá realizar hasta diez solicitudes por ventana de un minuto, configurable, sin afectar la cuota diaria.

Quien levanta el entorno instala Ollama y configura `OLLAMA_BASE_URL` y `OLLAMA_MODEL` para que `compras-service` alcance esa instancia compartida desde Compose (alternativamente, Compose incluye el perfil opcional `ollama` con red interna `http://ollama:11434` y descarga automática del modelo en `ollama-data`). Un administrador activo puede seleccionar otro modelo instalado desde la web; la configuración se guarda en Redis y se aplica a todas las cuentas y visitantes. Sin selección se usa `OLLAMA_MODEL`, cuyo valor inicial es `qwen2.5:3b`. La evaluación comparativa mostró mejor interpretación estructurada en español para Qwen 2.5 3B que para `llama3.2:latest`. Qwen se utiliza para la demostración académica no comercial; su Qwen Research License Agreement limita el uso a investigación/evaluación no comercial. Si el proyecto se vuelve comercial o redistribuye pesos, deberá revisarse la licencia y elegirse una alternativa autorizada. No se usan ni comparten suscripciones personales de ChatGPT.

## Consecuencias

### Positivas

- La interpretación conversacional se separa de las fuentes autorizadas de datos.
- El modelo local puede cambiarse por configuración sin asumir que conoce el catálogo.
- El administrador puede cambiar el modelo compartido sin reiniciar el servicio.

### Negativas

- El equipo que presenta debe disponer de recursos suficientes y ejecutar Ollama además de los contenedores de Compose.
- La selección de modelo depende de la persistencia local de Redis y de los modelos instalados en la instancia Ollama compartida.
- Se requieren controles de uso, validación de salida y protección de datos.
- El vencimiento absoluto puede interrumpir una conversación después de seis horas aunque siga activa; la persona deberá iniciar una nueva consulta.
- Compras asume una responsabilidad adicional y el modelo local consume recursos del equipo de presentación.
- La licencia de Qwen restringe el uso a investigación/evaluación no comercial; cambios de alcance requieren una revisión de licencia.

## Alternativas consideradas

- **Respuesta basada solo en conocimiento del modelo:** descartada, podría inventar eventos o disponibilidad.
- **Búsqueda mediante formulario sin IA:** más simple y predecible, pero no satisface la experiencia conversacional solicitada.
- **Servicio de asistente independiente:** separa despliegue y fallos, pero añade infraestructura; se podrá evaluar si el módulo crece.
- **Llama 3.2 3B local:** alternativa evaluada, pero tuvo menor exactitud en la muestra de extracción estructurada que Qwen 2.5 3B.
- **API externa compartida:** evita ejecutar un modelo local, pero agrega dependencia de red, credenciales y costo; no se usa en la integración inicial.
