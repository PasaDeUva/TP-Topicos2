# Opciones de modelos para el asistente

Esta guía prepara la ejecución local del asistente para la presentación. Quien inicia Ticket+ instala Ollama en su máquina y configura la URL de esa instancia; el contenedor de Compras obtiene de Ollama los tags instalados. Un administrador activo puede elegir en **Mi cuenta → Configuración del asistente** el modelo compartido por todos los usuarios.

## Candidatos para la presentación

| Opción | Tipo | Requisitos y consideraciones |
|---|---|---|
| **GLM mediante Ollama** | Candidato local | El tag y tamaño deben elegirse según el hardware disponible y verificarse en la evaluación. Descargarlo antes de la presentación. |
| **Qwen 2.5 3B mediante Ollama** | Predeterminado para la demo | Archivo de 1,9 GB; 2,2 GB residente en el equipo evaluado. Qwen Research License Agreement: uso no comercial para investigación/evaluación. |
| **Llama 3.2 3B mediante Ollama** | Alternativa local evaluada | Archivo de 2,0 GB; 2,6 GB residente en el equipo evaluado. Meta Llama 3.2 Community License. |
| **Gemini API / OpenRouter** | Alternativas remotas futuras | Requieren conectividad y credenciales de API; no forman parte del modo compartido inicial. |

Los tamaños indicados corresponden a los archivos publicados, no a la RAM mínima del equipo. La velocidad y la calidad deben medirse en la máquina que se utilizará para la presentación, con el resto de los servicios levantados.

Ollama es el programa que ejecuta modelos locales; Qwen, Llama y GLM son familias de modelos. Si se evalúa otro tag, verificar tamaño, licencia y capacidad para interpretar las consultas del proyecto en español.

## Qué deberá configurar quien administre la demostración

La persona que levanta el entorno prepara Ollama y su URL. `OLLAMA_MODEL` configura el modelo predeterminado cuando el administrador no seleccionó otro. Como mínimo:

1. Instalar Ollama en la máquina que ejecuta Compose y descargar el tag de modelo elegido.
2. En el `.env` local, configurar la URL y el modelo predeterminado de respaldo. Para Docker Desktop:

   ```dotenv
    OLLAMA_BASE_URL=http://host.docker.internal:11434
     OLLAMA_MODEL=qwen2.5:3b
    OLLAMA_TIMEOUT_SECONDS=60
   ```

   Compose usa `qwen2.5:3b` por defecto. El administrador puede elegir otro tag instalado para todos los usuarios. Como alternativa sin instalación en el host, Compose ofrece el perfil opcional `ollama` (`COMPOSE_PROFILES=ollama`, `OLLAMA_BASE_URL=http://ollama:11434`), accesible solo en la red interna de Docker.
3. Ollama debe aceptar conexiones desde Docker. Su valor por defecto suele escuchar solo en loopback; si se cambia el bind para permitir el acceso del contenedor, limitar el puerto 11434 al entorno local mediante el firewall y no exponerlo a redes públicas.
4. Ejecutar una comprobación de conectividad y una consulta en español antes de la presentación; medir latencia con los demás servicios activos. El timeout de la solicitud se puede ajustar con `OLLAMA_TIMEOUT_SECONDS`.
5. Verificar el comportamiento cuando Ollama no responde. CI usa un adaptador simulado y no depende de Ollama, descargas, GPU ni servicios externos.

El catálogo y las recomendaciones seguirán siendo la fuente de los eventos; el modelo interpretará la consulta y no decidirá la disponibilidad de entradas. El asistente compartido de la demostración no usará OAuth de ChatGPT para consumir el plan personal de quien levanta el entorno.

## Evaluación preliminar local

Comparativa exploratoria del 10 de diciembre de 2026 en el equipo disponible, usando el mismo prompt, esquema JSON y tres consultas en español: recomendación personalizada, fecha explícita y próximo fin de semana.

| Modelo | Archivo | Uso observado | Licencia informada por Ollama | Latencias por caso (recomendar / fecha / fin de semana) |
|---|---:|---|---|---|
| `llama3.2:latest` (3.2B, Q4_K_M) | 2,0 GB | 2,6 GB cargado, 100 % CPU, contexto 4096 | Meta Llama 3.2 Community License Agreement | 16,2 / 11,4 / 11,4 s; 1 de 3 filtros exactos |
| `qwen2.5:3b` (3.09B, Q4_K_M) | 1,9 GB | 2,2 GB cargado, 100 % CPU, contexto 4096 | Qwen Research License Agreement | 9,7 / 14,1 / 12,7 s; 3 de 3 filtros exactos o equivalentes tras normalización sin distinguir mayúsculas |

En esta muestra, Llama interpretó «18 de enero de 2027» como un intervalo distinto y devolvió un carácter inválido en el nombre de ciudad. Qwen obtuvo la fecha exacta; su variante `CÓrdoba` coincide con `Córdoba` después de normalizar mayúsculas. El tiempo total medio observado fue aproximadamente 13,0 s para Llama y 12,2 s para Qwen; las mediciones son pequeñas y no garantizan rendimiento estable.

Se probaron ambos modelos mediante el endpoint público conectado a Eventos y mediante el flujo autenticado de recomendaciones con un catálogo fixture. Además, una consulta pública de Qwen encontró una tarjeta cuyo identificador coincidía con el evento temporal sembrado en Eventos; ese dato de prueba se eliminó y se invalidó el cache al finalizar. La base local quedó vacía, por lo que consultas posteriores responden `sin_resultados`.

Los tamaños, cuantización, memoria residente, procesador y licencias se obtuvieron de `ollama ls`, `ollama ps` y `POST /api/show`. Qwen resultó el mejor candidato técnico en esta muestra. Su Qwen Research License Agreement limita el uso a fines no comerciales de investigación/evaluación; para uso comercial exige solicitar una licencia aparte. Al redistribuir los materiales requiere conservar el acuerdo y su atribución. Llama usa Meta Llama 3.2 Community License e incorpora su Acceptable Use Policy. La demostración académica actual no redistribuye los pesos del modelo.

## Alcance final de la entrega

La comunicación docente indica que la Etapa III no se exige. La entrega incluye búsquedas acotadas por ciudad y fecha, recomendaciones personalizadas autenticadas y el asistente local. Colas de venta, devoluciones, búsqueda avanzada completa y pruebas de carga quedan fuera de alcance.

## Seguimiento

- Ampliar las consultas de prueba con ubicaciones ambiguas y otros formatos de fecha para confirmar que el modelo seleccionado se mantiene estable.
- Revisar nuevamente las licencias si cambia el uso académico no comercial o si se van a redistribuir los pesos.
- La selección predeterminada de la demo está registrada en el [ADR-0018](adr/0018-asistente-conversacional.md).
- CI usa el proveedor simulado y no descarga modelos ni requiere conexión externa o GPU.

## Fuentes

- [Ollama: Qwen 2.5 3B](https://ollama.com/library/qwen2.5:3b) y [Llama 3.2 3B](https://ollama.com/library/llama3.2:3b).
