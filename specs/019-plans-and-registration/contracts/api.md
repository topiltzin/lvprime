# API

Errores con la forma actual: `422 {error:"validation_failed", fields:{campo: mensaje}}`.

## Públicas

| Ruta | Cuerpo | Respuesta |
|------|--------|-----------|
| `POST /api/registrations` | `{name, birthDate, gender, email, phone, planId, lang, privacyAccepted, website}` | `200 {ok, emailSent}`; `422`; `429` si se supera el máximo por hora |
| `POST /api/questionnaire/open` | `{token}` | `200 {firstName, lang, version}`; `410 {error:"link_invalid"}` |
| `POST /api/questionnaire` | `{token, parq, lifestyle, consent}` | `200 {ok, parqFlag}`; `410`; `422` |

- `website` es el campo trampa: si llega con texto, `200` sin guardar ni enviar.
- Menor de 18: `422` en `birthDate`, con la invitación a contactar.
- El precio nunca se toma del cliente.
- Ninguna ruta pública devuelve respuestas guardadas ni revela si un email ya existe.
- `410` es el mismo para firma incorrecta, caducado, anulado o ya usado.

## Solo coach (acceso por defecto de `server/index.js`)

| Ruta | Efecto |
|------|--------|
| `GET /api/registrations` | lista sin respuestas de salud |
| `GET /api/registrations/:id` | detalle con respuestas y `whatsappUrl` según el estado |
| `POST /api/registrations/:id/paid` | pasa a `paid`, envía el enlace |
| `POST /api/registrations/:id/resend` | reenvía el email del estado actual |
| `POST /api/registrations/:id/revoke` | anula el enlace |
| `DELETE /api/registrations/:id` | borra fila y respuestas |

## Emails (idioma de la clienta)

| Cuándo | Para | Contenido |
|--------|------|-----------|
| Registro | clienta | plan, importe, titular, IBAN, concepto, email y WhatsApp de la coach |
| Registro nuevo | coach (`COACH_EMAIL`) | nombre, plan, enlace a Registros |
| Pagado | clienta | enlace al cuestionario y caducidad |
| Cuestionario enviado | coach | nombre, aviso si hay "sí" en PAR-Q (sin respuestas), enlace a Registros |

El nombre se escapa en el HTML. Ningún email lleva datos de salud (el aviso a la coach solo dice "revisar PAR-Q").
