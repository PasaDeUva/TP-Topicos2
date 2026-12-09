# Opciones de modelos para el asistente

Esta guía reúne candidatos para evaluar durante la Etapa II. Se acordó usar inicialmente un modelo local configurado en Ollama; la variante concreta queda pendiente de pruebas. El asistente y la selección de modelos **todavía no están implementados**: las opciones de esta página no implican que ya puedan configurarse en Ticket+.

## Candidatos para la presentación

| Opción | Tipo | Requisitos y consideraciones |
|---|---|---|
| **Qwen 2.5 3B mediante Ollama** | Modelo local | Descargar el modelo antes de la presentación. El archivo publicado para `qwen2.5:3b` ocupa aproximadamente 1,9 GB; la memoria necesaria al ejecutarlo es mayor. Revisar su licencia. |
| **Llama 3.2 3B mediante Ollama** | Modelo local | Descargar el modelo antes de la presentación. El archivo publicado para `llama3.2:3b` ocupa aproximadamente 2 GB; la memoria necesaria al ejecutarlo es mayor. Revisar su licencia. |
| **Gemini API** | Alternativa remota, no comprometida | Requiere una clave de API y conectividad. Google ofrece un nivel gratuito para algunos modelos, sujeto a disponibilidad y límites del proyecto. |
| **OpenRouter con un modelo gratuito** | Alternativa remota, no comprometida | Requiere una clave de API y conectividad. La disponibilidad y los límites de los modelos gratuitos pueden cambiar; seleccionar explícitamente una variante gratuita. |

Los tamaños indicados corresponden a los archivos publicados, no a la RAM mínima del equipo. La velocidad y la calidad deben medirse en la máquina que se utilizará para la presentación, con el resto de los servicios levantados.

Ollama es el programa que ejecuta modelos locales; Qwen, Llama y GLM son familias de modelos. Antes de elegir uno, verificar tamaño, licencia y capacidad para interpretar las consultas del proyecto en español.

## Acceso con cuentas de otras herramientas

- **OpenAI:** la facturación habitual de la API se administra por separado de ChatGPT. [Sign in with ChatGPT](https://developers.openai.com/siwc) permite a usuarios elegibles autorizar el uso de su propio plan en aplicaciones compatibles sin configurar una clave de API. Sin embargo, sus [términos, sección 3.1](https://openai.com/policies/sign-in-with-chatgpt-terms/), prohíben usar la suscripción de una persona para responder solicitudes de otra. Por ello, no es una opción para alimentar el chat público de Ticket+ con el plan del operador. Esta integración no está implementada.
- **OpenCode:** la documentación de OpenCode indica que sus modelos de chat gratuitos requieren usarse dentro de OpenCode. No deben darse por disponibles como una API gratuita para Ticket+.
- **Antigravity:** contar con una sesión de la herramienta no constituye, por sí solo, un contrato de API para Ticket+. Si se desea usar modelos de Google desde la aplicación, evaluar el acceso oficial mediante Gemini API y sus condiciones.

## Qué deberá configurar quien administre la demostración

La implementación deberá documentar los nombres concretos de las variables y los pasos de configuración cuando se elija el mecanismo de integración. Como mínimo, la persona que levante el entorno necesitará:

1. Elegir un proveedor y un modelo entre los que la aplicación haya implementado y verificado.
2. Para uso local, instalar el ejecutor, descargar el modelo y comprobar que el servicio sea accesible desde el contenedor que aloje el asistente.
3. Para una API remota, configurar la clave únicamente en el backend y verificar conectividad, límites y costos de la cuenta. No incluir credenciales en el repositorio ni enviarlas al navegador.
4. Ejecutar una prueba de consulta por ciudad y fechas y comprobar también el comportamiento cuando el proveedor no esté disponible.

La selección no debe hacerse automáticamente entre proveedores con distintas condiciones de costo o privacidad. El catálogo y las recomendaciones seguirán siendo la fuente de los eventos; el modelo interpretará la consulta y no decidirá la disponibilidad de entradas.

## Evaluación pendiente

- Evaluar variantes locales con las mismas consultas en español, incluyendo ubicación ambigua y aclaraciones de fechas. Una comparación remota puede evaluarse por separado si se decide ampliar el alcance.
- Si se evalúa Sign in with ChatGPT para uso individual, respetar los términos aplicables: cada usuario elegible debe autorizar su propio plan y no se puede usar la suscripción del operador para atender solicitudes de otros usuarios.
- Registrar tiempos de respuesta, uso de memoria, calidad de la interpretación, costo, privacidad y licencias en el hardware objetivo.
- Probar CI con un proveedor simulado, sin depender de conexión externa, claves reales ni GPU.
- Registrar la opción elegida y la configuración real en el [ADR-0018](adr/0018-asistente-conversacional.md) y en la documentación de ejecución.

## Fuentes

- [Ollama: Qwen 2.5 3B](https://ollama.com/library/qwen2.5:3b) y [Llama 3.2 3B](https://ollama.com/library/llama3.2:3b).
- [Gemini API: límites de uso](https://ai.google.dev/gemini-api/docs/rate-limits).
- [OpenRouter: límites de uso](https://openrouter.ai/docs/api/reference/limits).
- [OpenCode: modelos de Console](https://opencode.ai/docs/zen/).
- [OpenAI: facturación de ChatGPT y la API](https://help.openai.com/en/articles/9039756-billing-settings-in-chatgpt-vs-platform).
- [OpenAI: uso de planes de ChatGPT en aplicaciones abiertas](https://developers.openai.com/siwc/token-sharing-open-source).
