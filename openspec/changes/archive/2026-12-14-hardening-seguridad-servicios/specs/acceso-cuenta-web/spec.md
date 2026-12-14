# Spec Delta

## ADDED Requirements

### Requirement: Limitación de tasa en registro e inicio de sesión
Identity MUST aplicar limitación de tasa (rate limiting) sobre los endpoints de registro (`/auth/register`) e inicio de sesión (`/auth/login` y `/auth/web/login`) para mitigar ataques de fuerza bruta y abuso automatizado.

#### Scenario: Exceso de intentos de inicio de sesión o registro
- **WHEN** un cliente supera el límite configurado de solicitudes en `/auth/login`, `/auth/web/login` o `/auth/register` dentro de la ventana de tiempo vigente
- **THEN** Identity rechaza las solicitudes excedentes con código `429 Too Many Requests` e incluye el header `Retry-After` sin procesar la autenticación ni el registro

#### Scenario: Solicitudes dentro del límite permitido
- **WHEN** un cliente realiza solicitudes dentro de la cuota configurada o luego de transcurrida la ventana de enfriamiento
- **THEN** Identity procesa normalmente el registro o inicio de sesión manteniendo el contrato existente
