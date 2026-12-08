# Implementation Plan: Presentación de planes y registro de clientas

**Branch**: `019-plans-and-registration` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/019-plans-and-registration/spec.md`

**Indicación al planificar**: el "40+" actual se mantiene; "Sobre mí" no menciona edades.

## Summary

La raíz del sitio, sin sesión, pasa a ser una portada pública (planes, "Sobre mí", registro) en vez de la pantalla de inicio de sesión. El registro se guarda en una tabla nueva y envía los datos de pago por email. La coach gestiona los registros en una vista nueva; al marcar "pagado" se envía un enlace firmado al PAR-Q y al cuestionario de salud, cuyas respuestas se guardan en la misma fila. Todo se apoya en lo que ya existe (SPA sin framework, API en Node, Supabase, Resend, i18n ES/EN), sin dependencias nuevas. Decisiones en [research.md](./research.md).

## Technical Context

**Language/Version**: JavaScript (ESM), Node >= 22.5

**Primary Dependencies**: Vite 8, `@supabase/supabase-js`, Resend por REST (`server/lib/email.js`). Ninguna nueva.

**Storage**: Supabase PostgreSQL, tabla nueva `registrations` ([data-model.md](./data-model.md))

**Testing**: `node --test` (`npm test`), con almacén y envío de email sustituibles en pruebas

**Target Platform**: Vercel (estático + una función) y navegador, móvil primero

**Project Type**: aplicación web en `app/`

**Performance Goals**: portada legible en un móvil sin esperar más llamadas que la de sesión; emails en < 5 min (SC-003)

**Constraints**: CSP actual sin cambios (sin scripts de terceros ni CAPTCHA); datos de salud nunca en emails, URLs ni logs

**Scale/Scope**: decenas de registros al mes; una coach

## Constitution Check

| Principio | Antes de Phase 0 | Tras Phase 1 |
|-----------|------------------|--------------|
| I. Content & Program Quality | N/A: no genera programas | N/A |
| II. Verify-Before-Save | Cumple: el servidor valida cada escritura | Cumple: validación en [contracts/api.md](./contracts/api.md) y pruebas |
| III. UX Consistency | Cumple: mismo diseño, i18n y fechas `YYYY-MM-DD` | Cumple |
| IV. Performance | Cumple | Cumple |
| Customer Data Standards | **Violación justificada** (ver Complexity Tracking) | Igual; requiere enmienda |

La enmienda de la constitución (`/speckit-constitution`) es la primera tarea y debe estar hecha antes de publicar.

## Project Structure

### Documentation (this feature)

```text
specs/019-plans-and-registration/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.md
│   └── ui.md
└── tasks.md          # lo crea /speckit-tasks
```

### Source Code (repository root)

```text
app/
├── src/
│   ├── main.js                       # editar: portada sin sesión, #/login, #/cuestionario, #/registrations
│   ├── lib/plans.js                  # nuevo: planes y precios (lo usan cliente y servidor)
│   ├── lib/questionnaire.js          # nuevo: preguntas ES/EN (lo usan cliente y servidor)
│   ├── lib/strings.js                # editar: textos ES/EN
│   ├── views/home-view.js            # nuevo: planes, Sobre mí, registro
│   ├── views/questionnaire-view.js   # nuevo
│   ├── views/registrations-view.js   # nuevo: coach
│   ├── components/sidebar.js         # editar: acceso a Registros
│   ├── styles/home.css               # nuevo
│   └── api-client.js                 # editar
├── server/
│   ├── index.js                      # editar: rutas
│   ├── handlers/registrations.js     # nuevo
│   ├── lib/registrations.js          # nuevo: acceso a la tabla y token del enlace
│   ├── lib/registration-emails.js    # nuevo: plantillas ES/EN
│   └── migrations/020-registrations.{sql,js}
├── public/privacy.html               # editar: ES/EN
├── public/entrenamiento-personal.html # editar: "Iniciar sesión" apunta a /#/login
├── .env.example, README.md           # editar
└── tests/{unit,integration}/registrations*.test.js
```

**Structure Decision**: se sigue la estructura actual de `app/` (vistas en `src/views`, un handler por dominio, migración numerada).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Datos de clientas fuera de `customers/[nombre]/` y datos personales (fecha de nacimiento, género, teléfono) además de los de entrenamiento | El registro público y los cuestionarios deben guardarse solos (spec, US2 y US3) | Archivos en el repositorio no pueden escribirse desde Vercel y expondrían datos de salud en git; la app ya usa Supabase desde la spec 006 |

## Pendiente de la coach (bloquea publicar, no programar)

- Titular, IBAN, email de contacto y WhatsApp.
- Dominio verificado en Resend.
- Confirmar el texto del PAR-Q y las preguntas de estilo de vida ([contracts/ui.md](./contracts/ui.md)).
- Revisar los textos de "Sobre mí" y las traducciones.
