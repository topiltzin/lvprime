# Quickstart: validar la funcionalidad

## Preparación

1. Ejecutar `app/server/migrations/020-registrations.sql` en el SQL Editor de Supabase y comprobar con `node --env-file=.env.local server/migrations/020-registrations.js`.
2. En `app/.env.local`: `EMAIL_API_KEY`, `EMAIL_FROM`, `APP_URL`, `PAYMENT_ACCOUNT_HOLDER`, `PAYMENT_IBAN`, `COACH_EMAIL`, `COACH_WHATSAPP`. Sin `COACH_AUTH_DISABLED` (si no, la portada no aparece). Sin dominio verificado, usar como clienta el email de la cuenta de Resend.
3. `cd app && npm test && npm run dev`

## Escenarios

| # | Hacer | Esperado |
|---|-------|----------|
| 1 | Abrir `/` en ancho de móvil sin sesión | 3 planes con 38/52/87 €, menú, "40+" bajo el logo, "Sobre mí" sin edades ni fechas |
| 2 | Cambiar a EN | Todo lo público en inglés |
| 3 | Registrarse desde "Premium" | Premium preseleccionado; llegan email de pago y aviso a la coach |
| 4 | Fecha de nacimiento de un menor | No se guarda; mensaje para contactar |
| 5 | Registrar el mismo email otra vez | Sin duplicado en Registros |
| 6 | Iniciar sesión como coach, marcar pagado dos veces seguidas | Un solo email con enlace |
| 7 | Abrir el enlace y enviar con un "sí" en PAR-Q | Recomendación médica; en Registros, "revisar PAR-Q" y respuestas; el email a la coach no las incluye |
| 8 | Reabrir el enlace; anular otro y abrirlo | "Enlace no válido" y cómo pedir otro |
| 9 | Como clienta con cuenta, pedir `/api/registrations` | `403` |
| 10 | Quitar `PAYMENT_IBAN` y registrarse | Registro guardado, pantalla con contacto, "email no enviado" |
| 11 | Eliminar un registro | Desaparece con sus respuestas |
| 12 | Como coach y como clienta, entrar como siempre | Sus vistas funcionan igual |
