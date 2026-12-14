# Tasks

## 1. Definición técnica y evaluación de modelo

- [x] 1.1 Permitir seleccionar `OLLAMA_BASE_URL` y `OLLAMA_MODEL` desde el entorno de Compras y Docker Compose; documentar la configuración y probar valores predeterminados y overrides de ambos campos.
- [x] 1.2 Cerrar y documentar ejemplos HTTP; la expiración queda fijada en seis horas absolutas y el límite de ráfaga en diez solicitudes por minuto por IP y cookie (configurable); verificar que frontend y backend compartan fixtures de contrato.

## 2. Backend del asistente y control de uso

- [x] 2.1 Implementar el módulo del asistente en `compras-service`, `POST /asistente/mensajes` y adaptador configurable a Ollama; probar consultas iniciales, aclaraciones, salida estructurada inválida y fallos simulados de Ollama o Eventos.
- [x] 2.2 Resolver fechas relativas con reloj y zona horaria definidos; probar lunes a jueves, viernes a domingo, cambio de mes y fecha explícita.
- [x] 2.3 Implementar en Redis límites diarios atómicos y compartidos: tres respuestas completadas por cada control de IP y cookie anónima, y 30 configurables por cuenta autenticada, reiniciados a medianoche de Argentina; probar concurrencia, aclaraciones sin cargo, devolución ante error, IP compartida y fallo cerrado ante caída de Redis.
- [ ] 2.4 Integrar recomendaciones autenticadas consumiendo el contrato del vertical Compras, sin volver a implementar preferencias ni ranking; probar aislamiento, sesión inválida y búsqueda pública sin historial. Bloqueada hasta que el contrato/servicio del vertical Compras esté disponible para integración.
- [x] 2.5 Detectar internamente la intención `buscar` o `recomendar` y delegar las recomendaciones a un caso de uso inyectable; probar con un proveedor simulado solicitudes de visitantes, clientes, resultados vacíos y errores de autorización o disponibilidad, sin implementar preferencias ni ranking.
- [x] 2.6 Listar modelos instalados en Ollama y guardar la selección global en Redis; probar lectura, guardado, restablecimiento y rechazo de modelos no instalados.
- [x] 2.7 Proteger la configuración con el rol administrador vigente y aplicar el modelo seleccionado a cuentas y visitantes; probar rechazo a otros roles y uso compartido.

## 3. Interfaz web del chat

- [x] 3.1 Integrar el chat como ventana flotante en el shell compartido, sin duplicar manejo base de sesión; `#asistente` debe abrirla sin reemplazar la ruta. Usar fixtures y verificar abrir/cerrar, Escape, envío, aclaraciones, tarjetas a `#eventos/:id`, carga, cuota, vacío, errores y accesibilidad.
- [x] 3.2 Agregar en Cuenta la configuración del modelo visible solo para administrador activo; probar la selección y que un cliente no vea la sección.

## 4. Verificación integrada del asistente

- [x] 4.1 En la PC de presentación, descargar y evaluar las variantes locales candidatas de Ollama con consultas en español y el recorrido integrado público/autenticado; registrar tamaño, licencia, recursos y latencia, y comprobar que los eventos mostrados existan. CI usa un adaptador simulado sin descargar modelos ni requerir GPU.
- [x] 4.2 Verificar cuotas y aclaraciones entre medianoche, respuestas 429/503, fallos de Ollama/Eventos/Redis y ausencia de datos privados en respuestas y logs.
- [x] 4.3 Documentar el alcance final tras la comunicación docente: la Etapa III no se exige; colas, devoluciones, búsqueda avanzada completa y pruebas de carga quedan fuera de esta entrega.
- [x] 4.4 Verificar en Compose el listado y guardado del modelo por administrador y el rechazo de un organizador; restaurar el modelo predeterminado después de la prueba.

## Workflow follow-up

- Validar y archivar el change después de completar la implementación y revisión.
