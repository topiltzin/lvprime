# Research: Presentación de planes y registro

## R1. Dónde vive la portada
- **Decision**: vista nueva en la SPA. Sin sesión y con hash vacío o `#/` se muestra la portada; `#/login` muestra el acceso. Cualquier otra ruta privada sin sesión sigue llevando al login, como hoy.
- **Rationale**: reutiliza estilos, i18n ES/EN y cliente de API.
- **Alternatives**: página estática en `public/` (duplica i18n y necesita un script aparte); reemplazar `entrenamiento-personal` (no es lo que se abre al entrar). Coste asumido: la portada se pinta con JavaScript; el SEO sigue apoyado en `entrenamiento-personal`.

## R2. Almacenamiento
- **Decision**: una sola tabla `registrations`, respuestas en columnas JSON, RLS activado sin políticas (como `customer_messages`).
- **Rationale**: una persona, un registro, un cuestionario; borrar la fila borra todo (FR-015).
- **Alternatives**: tablas separadas para respuestas y enlaces (sin beneficio a esta escala); crear la ficha en `customers` al registrarse (llenaría el panel de personas que no han pagado).

## R3. Enlace del cuestionario
- **Decision**: token firmado `id.firma`, con la firma HMAC sobre id, versión y caducidad, usando una clave derivada propia (mismo patrón que el reseteo de contraseña). Caduca a los 14 días. Anular o reenviar tras anular sube la versión. Enviado el cuestionario, deja de valer.
- **Rationale**: no se guarda el token y se puede reconstruir para el mensaje de WhatsApp sin invalidar el del email.
- **Alternatives**: token aleatorio guardado como hash (no se podría volver a mostrar). Coste asumido: rotar `SESSION_SECRET` invalida los enlaces pendientes; basta con reenviarlos.
- El token viaja en el fragmento (`#/cuestionario/<token>`) y en el cuerpo de POST, así no queda en logs del servidor.

## R4. Mensajes
- **Decision**: email con Resend, esperando el resultado y anotando la fecha de envío. WhatsApp mediante enlace `wa.me` con el texto preparado, pulsado por la coach.
- **Rationale**: ya existe `sendEmail`; WhatsApp automático exige cuenta Business API.
- Si falla el envío, el registro se conserva, la pantalla muestra support@lv-prime.eu y la coach ve "email no enviado".

## R5. Datos de pago
- **Decision**: variables de entorno (`PAYMENT_ACCOUNT_HOLDER`, `PAYMENT_IBAN`, `COACH_EMAIL`, `COACH_WHATSAPP`).
- **Rationale**: fuera del repositorio y del código del navegador (FR-012).
- **Alternatives**: pantalla de ajustes (innecesaria para datos que casi no cambian).

## R6. Abuso del formulario público
- **Decision**: campo trampa oculto, un email de pago por dirección cada 10 minutos y máximo 20 registros nuevos por hora en total, ambos comprobados en la base de datos.
- **Rationale**: funciona entre instancias de Vercel y no cambia la CSP.
- **Alternatives**: CAPTCHA (script de terceros); contador en memoria (no sirve en serverless).

## R7. Registro repetido
- **Decision**: si ya hay un registro pendiente con ese email, solo se actualizan plan, precio e idioma; el resto de datos no cambia. Si el anterior ya está pagado, se crea otro (renovación). La respuesta es idéntica en todos los casos.
- **Rationale**: nadie puede sustituir el teléfono de otra persona ni averiguar quién se ha registrado.

## R8. PAR-Q
- **Decision**: las 7 preguntas del PAR-Q clásico como texto inicial, en un archivo de datos fácil de cambiar. La coach debe confirmar que es la versión que usa.
- **Alternatives**: PAR-Q+ (es más largo, con preguntas de seguimiento, y entiendo que su licencia pide usarlo íntegro y sin cambios; comprobarlo si la coach lo prefiere).
