# Data Model

## Plan (`app/src/lib/plans.js`, no es tabla)

| id | precio (EUR/mes) | nombre ES / EN |
|----|------------------|----------------|
| `essential` | 38 | Esencial / Essential |
| `nutrition` | 52 | Rutina + Alimentación / Training + Nutrition |
| `premium` | 87 | Premium / Premium |

## Tabla `registrations`

| Campo | Tipo | Reglas |
|-------|------|--------|
| id | bigint identity | PK; concepto de transferencia `LVP-<id con 4 cifras>` |
| name | text | 2–100 caracteres, sin saltos de línea |
| birth_date | date | fecha real, edad >= 18 |
| gender | text | `female`, `male`, `other`, `undisclosed` |
| email | text | formato válido, en minúsculas, <= 254 |
| phone | text | `+` y 8–15 dígitos |
| plan_id | text | uno de los tres |
| price_eur | integer | copiado del plan por el servidor |
| lang | text | `es`, `en` |
| status | text | `pending`, `paid`, `completed` |
| privacy_accepted_at | timestamptz | obligatorio |
| created_at | timestamptz | `now()` |
| payment_email_at | timestamptz null | último envío correcto |
| paid_at | timestamptz null | |
| link_version | integer | empieza en 1 |
| link_expires_at | timestamptz null | `null` = sin enlace activo |
| link_email_at | timestamptz null | último envío correcto |
| parq | jsonb null | respuestas |
| lifestyle | jsonb null | respuestas |
| questionnaire_version | integer null | versión de las preguntas contestadas |
| parq_flag | boolean | algún "sí" en el PAR-Q |
| health_consent_at | timestamptz null | consentimiento y declaración de veracidad |
| completed_at | timestamptz null | |

Índice único parcial: `email` donde `status = 'pending'`. RLS activado sin políticas.

## Estados

```text
pending --coach: pagado--> paid --clienta: envía cuestionario--> completed
   \_______________________ coach: eliminar (desde cualquier estado) _______/
```

- `pending → paid` es una actualización condicionada al estado: una doble pulsación envía un solo email.
- `paid → completed` igual: el cuestionario solo se guarda una vez.
- Anular enlace: `link_version + 1`, `link_expires_at = null`. Reenviar: `link_expires_at = ahora + 14 días`.
