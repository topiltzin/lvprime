---
description: "Tareas: presentación de planes y registro de clientas"
---

# Tasks: Presentación de planes y registro de clientas

**Input**: `specs/019-plans-and-registration/` (plan.md, spec.md, research.md, data-model.md, contracts/api.md, contracts/ui.md, quickstart.md)

**Tests**: incluidos porque plan.md los prevé. Usan `node --test` (`cd app && npm test`), sin Supabase ni Resend reales.

**Reglas para todas las tareas**: sin dependencias nuevas; sin cambiar la CSP; textos de interfaz en `app/src/lib/strings.js` en `STRINGS_EN` y `STRINGS_ES` con las mismas claves y el mismo orden; DOM con `textContent` (nunca `innerHTML` con datos); nunca registrar en logs respuestas de salud ni tokens; el "40+" existente no se toca.

## Phase 1: Setup

- [X] T001 Enmendar la sección "Customer Data Standards" de `.specify/memory/constitution.md` (con `/speckit-constitution`, versión 1.1.0): permitir en Supabase, con RLS sin políticas, los datos de registro (nombre, fecha de nacimiento, género, email, teléfono) y de salud (PAR-Q, estilo de vida) con consentimiento explícito, visibles solo para la coach y borrables
- [X] T002 [P] Añadir a `app/.env.example` las variables `PAYMENT_ACCOUNT_HOLDER`, `PAYMENT_IBAN`, `COACH_EMAIL`, `COACH_WHATSAPP` (vacías, con un comentario cada una; `APP_URL` ya existe)
- [X] T003 [P] Crear `app/src/styles/home.css` (estilos de portada, cuestionario y registros, móvil primero, usando las variables de `app/src/styles/tokens.css`) e importarlo en `app/src/styles/main.css` antes de `responsive.css`

## Phase 2: Foundational (bloquea las historias)

- [X] T004 [P] Crear `app/src/lib/plans.js`: exportar `PLANS` = `essential` 38 (Esencial/Essential), `nutrition` 52 (Rutina + Alimentación/Training + Nutrition), `premium` 87 (Premium), cada uno `{id, priceEur, name:{es,en}}`, y `getPlan(id)`. Módulo sin imports del navegador (lo usa también el servidor)
- [X] T005 En `app/src/main.js`, separar el modo público: antes de pedir sesión, dejar un punto de ruta para hashes que funcionan con o sin sesión (como ya hace `#/reset-password`). Sin sesión: hash vacío o `#/` muestra la portada (`renderHome` de `app/src/views/home-view.js`, creada aquí como esqueleto); `#/login` muestra `renderLogin` y al entrar pone `#/` y recarga; cualquier otro hash sigue como hoy (401 → login). En modo público no montar el chat ni la barra lateral ni el popup de bienvenida, reaccionar a `hashchange` entre portada y login, y sustituir el chip "Coach workspace" de `#header-account` por el enlace "Iniciar sesión" a `#/login`. Con sesión nada cambia
- [X] T006 [P] En `app/public/entrenamiento-personal.html`, cambiar los cuatro botones "Iniciar sesión"/"Log in" de `href="/"` a `href="/#/login"`

**Checkpoint**: sin sesión se ve una portada vacía con acceso a iniciar sesión; coach y clientas entran como antes.

## Phase 3: User Story 1 - Ver y comparar los planes (P1) 🎯

**Goal**: los tres planes visibles al abrir la web.

**Independent Test**: abrir `/` sin sesión en un móvil y leer precio y contenido de cada plan, en ES y EN.

- [X] T007 [US1] Añadir a `app/src/lib/strings.js` las claves `home.*`: presentación breve, qué incluye cada plan (Esencial: rutina mensual; feedback y dudas por WhatsApp; llamada al inicio y al final. Rutina + Alimentación: lo anterior más guía de alimentación mensual. Premium: rutina mensual; plan de alimentación con macros personalizados; feedback y dudas por WhatsApp; llamada cada 2 semanas), "al mes", botón "Elegir este plan", menú "Planes" e "Iniciar sesión"
- [X] T008 [US1] Implementar en `app/src/views/home-view.js` la presentación y las 3 tarjetas desde `PLANS`, con precio en euros y botón por plan, y el menú público (Planes, Iniciar sesión) usando `scrollIntoView` (no hashes, que son rutas); respetar `prefers-reduced-motion`; estilos en `app/src/styles/home.css`

**Checkpoint**: escenario 1 de quickstart.md (parte de planes) y escenario 2.

## Phase 4: User Story 2 - Registrarse y recibir los datos de pago (P1)

**Goal**: registro guardado, email con IBAN, aviso a la coach y lista de registros.

**Independent Test**: registrarse, recibir el email y ver el registro como "pendiente de pago" con la sesión de coach.

- [X] T009 [P] [US2] Crear `app/server/migrations/020-registrations.sql` (re-ejecutable, estilo de `018-customer-messages.sql`) con la tabla `registrations`: `id bigint identity PK`; `name text` 2–100; `birth_date date`; `gender` en (`female`,`male`,`other`,`undisclosed`); `email text` <= 254 en minúsculas; `phone text` `+` y 8–15 dígitos; `plan_id` en (`essential`,`nutrition`,`premium`); `price_eur integer`; `lang` en (`es`,`en`); `status` en (`pending`,`paid`,`completed`) por defecto `pending`; `privacy_accepted_at timestamptz NOT NULL`; `created_at timestamptz DEFAULT now()`; `payment_email_at`, `paid_at`, `link_expires_at`, `link_email_at`, `health_consent_at`, `completed_at` timestamptz NULL; `link_version integer DEFAULT 1`; `parq jsonb`, `lifestyle jsonb`, `questionnaire_version integer` NULL; `parq_flag boolean DEFAULT false`. Índice único parcial en `email` donde `status='pending'`; `ENABLE ROW LEVEL SECURITY` sin políticas
- [X] T010 [P] [US2] Crear `app/server/migrations/020-registrations.js` que verifique la tabla, copiando el patrón de `018-customer-messages.js`
- [X] T011 [US2] Crear `app/server/lib/registrations.js` con: `findPendingByEmail`, `countCreatedSince`, `insert`, `update(id, patch, {expectedStatus})` (devuelve null si el estado no coincide), `list` (sin `parq` ni `lifestyle`), `get`, `remove`; errores como `DatabaseError`; `setRegistrationsForTests(impl)` como en `app/server/lib/messages.js`. Un choque del índice único al insertar se trata como "ya existe pendiente"
- [X] T012 [P] [US2] Crear `app/server/lib/registration-emails.js` (funciones puras que devuelven `{subject,text,html}` en `es`/`en`): datos de pago (plan, importe, titular, IBAN, concepto `LVP-` + id a 4 cifras, `COACH_EMAIL`, `COACH_WHATSAPP`) y aviso a la coach de registro nuevo (nombre, plan, `APP_URL/#/registrations`). Escapar el nombre en el HTML
- [X] T013 [US2] Crear `app/server/handlers/registrations.js` con `POST /api/registrations` según `contracts/api.md`: campo trampa `website` con texto → 200 sin guardar; validar `name` (2–100, sin saltos de línea), `birthDate` (fecha real, edad >= 18, mensaje que invita a contactar a support@lv-prime.eu), `gender`, `email`, `phone`, `planId`, `lang`, `privacyAccepted === true`; precio desde `getPlan`; si ya hay pendiente con ese email actualizar solo `plan_id`, `price_eur`, `lang`; máximo 20 registros nuevos por hora (429); un email de pago por dirección cada 10 minutos según `payment_email_at`; si faltan `PAYMENT_*`/`COACH_*` o falla `sendEmail`, conservar el registro y responder `{ok:true, emailSent:false}`; avisar a la coach solo en registros nuevos; no revelar si el email existía
- [X] T014 [US2] En `app/server/handlers/registrations.js` añadir los handlers de coach `GET /api/registrations`, `GET /api/registrations/:id`, `POST /api/registrations/:id/resend` (en `pending` reenvía datos de pago) y `DELETE /api/registrations/:id`; id no numérico o inexistente → 404; la lista incluye concepto y `emailFailed`; el detalle incluye `whatsappUrl` (`https://wa.me/<dígitos>?text=` con los datos de pago en el idioma de la clienta si está `pending`)
- [X] T015 [US2] Registrar las rutas en `app/server/index.js`: `POST /api/registrations` en `PUBLIC_ROUTES`; las demás en `ROUTES` sin etiqueta `access` (solo coach)
- [X] T016 [US2] Crear `app/tests/integration/registrations.test.js` (patrón de `messages.test.js` y `helpers.js`, con `setRegistrationsForTests` y `setEmailSenderForTests`): alta válida envía 2 emails; menor de 18 → 422; email repetido no duplica ni cambia teléfono; trampa no guarda; 21.º registro → 429; fallo de email → `emailSent:false`; sin sesión → 401 y clienta → 403 en rutas de coach
- [X] T017 [US2] Añadir `submitRegistration`, `getRegistrations`, `getRegistration`, `resendRegistration`, `deleteRegistration` a `app/src/api-client.js` (la pública no debe disparar el manejador de 401)
- [X] T018 [US2] En `app/src/views/home-view.js` añadir la sección "¿Ya escogiste tu plan? Regístrate aquí" con formulario (plan, nombre, fecha de nacimiento, género incluido "prefiero no decirlo", email, teléfono con prefijo internacional, casilla de privacidad enlazando `/privacy`, campo trampa `website` oculto), entrada "Registro" en el menú, preselección desde el botón de cada plan, errores por campo sin perder lo escrito, botón desactivado mientras envía y confirmación según `emailSent`; claves `register.*` en `app/src/lib/strings.js`
- [X] T019 [US2] Crear `app/src/views/registrations-view.js` (lista con nombre, plan, importe, concepto, estado, "email no enviado"; detalle con contacto, reenviar, WhatsApp y eliminar con confirmación dentro de la página, sin `confirm()`); añadir la ruta `#/registrations` solo coach en `app/src/main.js` y un enlace "Registros" para la coach en `app/src/components/header-account.js` (visible también en móvil); claves `reg.*` en `app/src/lib/strings.js`
- [X] T020 [P] [US2] Añadir a `app/public/privacy.html`, en las secciones ES y EN, los datos del registro, su finalidad, que los pagos son por transferencia, conservación y borrado a petición; actualizar la fecha

**Checkpoint**: escenarios 3, 4, 5, 9, 10 y 11 de quickstart.md.

## Phase 5: User Story 3 - Confirmar pago y cuestionarios (P2)

**Goal**: marcar pagado, enviar el enlace, guardar PAR-Q y estilo de vida.

**Independent Test**: marcar un registro de prueba como pagado, enviar el cuestionario desde el enlace y ver las respuestas como coach.

- [X] T021 [P] [US3] Crear `app/src/lib/questionnaire.js`: `QUESTIONNAIRE_VERSION = 1`, `PARQ` (las 7 preguntas) y `LIFESTYLE` (las 10) de `contracts/ui.md`, cada una `{id, type: 'yesno'|'text'|'choice'|'scale', required, label:{es,en}}` (texto máximo 1000 caracteres; estrés 1–5; embarazo `na`/`pregnant`/`postpartum` más detalle), y `validateAnswers(parq, lifestyle)` que rechaza ids desconocidos. Sin imports del navegador
- [X] T022 [US3] En `app/server/auth.js` exportar la firma del enlace con clave derivada propia (`'lvprime-questionnaire'`, como `signReset`); en `app/server/lib/registrations.js` añadir `createLinkToken(row)` = `id.HMAC(id.link_version.link_expires_at_ms)` y `readLinkToken(token)` (comparación en tiempo constante; null si firma mala, caducado, `link_expires_at` nulo o `status` distinto de `paid`)
- [X] T023 [P] [US3] En `app/server/lib/registration-emails.js` añadir: enlace `APP_URL/#/cuestionario/<token>` con caducidad (14 días), en `es`/`en`; y aviso a la coach de cuestionario enviado (nombre, "revisar PAR-Q" si hay algún sí, enlace a Registros, sin respuestas)
- [X] T024 [US3] En `app/server/handlers/registrations.js` añadir `POST /api/registrations/:id/paid` (actualización condicionada a `pending`; fija `paid_at` y `link_expires_at` a +14 días; envía enlace y anota `link_email_at`; repetida → 200 sin enviar), `/revoke` (solo `paid`: `link_version+1`, `link_expires_at=null`), extender `/resend` para `paid` (nueva caducidad) y devolver 409 en `completed`; `emailFailed` también para `paid` sin `link_email_at`; `whatsappUrl` con el enlace activo
- [X] T025 [US3] En el mismo archivo añadir `POST /api/questionnaire/open {token}` → `{firstName, lang, version}` y `POST /api/questionnaire {token, parq, lifestyle, consent}`: `consent === true`, `validateAnswers`, guardar `parq`, `lifestyle`, `questionnaire_version`, `parq_flag`, `health_consent_at`, `completed_at`, `status='completed'` condicionado a `paid`; 410 `link_invalid` para cualquier token no válido; avisar a la coach (un fallo del aviso no falla el envío)
- [X] T026 [US3] Registrar en `app/server/index.js` las dos rutas de cuestionario como públicas y `paid`/`revoke` como solo coach
- [X] T027 [US3] Crear `app/tests/integration/registrations-questionnaire.test.js`: doble "pagado" envía un email; envío válido guarda y marca `parq_flag`; segundo envío, token alterado, caducado y anulado → 410; sin consentimiento → 422; ningún email contiene respuestas
- [X] T028 [US3] Crear `app/src/views/questionnaire-view.js` y la ruta `#/cuestionario/<token>` en `app/src/main.js` (funciona con o sin sesión, sin barra lateral ni chat, en el idioma devuelto por `open` sin cambiar la preferencia guardada); consentimiento y declaración de veracidad; errores sin perder respuestas; con `parqFlag` recomendar consultar al médico; enlace no válido → cómo pedir otro (support@lv-prime.eu). Añadir `openQuestionnaire` y `submitQuestionnaire` a `app/src/api-client.js` y claves `quiz.*` a `app/src/lib/strings.js`
- [X] T029 [US3] En `app/src/views/registrations-view.js` añadir marcar pagado, reenviar enlace, anular enlace, aviso "revisar PAR-Q" y las respuestas con sus preguntas; añadir `markRegistrationPaid` y `revokeRegistrationLink` a `app/src/api-client.js`
- [X] T030 [P] [US3] Añadir a `app/public/privacy.html` (ES y EN) los datos de salud recogidos, consentimiento explícito y cómo retirarlo, y que solo la coach los ve

**Checkpoint**: escenarios 6, 7 y 8 de quickstart.md.

## Phase 6: User Story 4 - Conocer a la coach (P2)

**Goal**: sección "Sobre mí" accesible desde el menú.

**Independent Test**: desde el menú público llegar a "Sobre mí" y no ver edades ni fechas de certificados.

- [X] T031 [US4] Añadir "Sobre mí" en `app/src/views/home-view.js` entre planes y registro, con entrada en el menú, y claves `about.*` en `app/src/lib/strings.js` (ES según el borrador de `contracts/ui.md` y su traducción EN); sin edades ni fechas

**Checkpoint**: escenario 1 de quickstart.md completo.

## Phase 7: Polish & Cross-Cutting

- [X] T032 [P] Documentar en `app/README.md` la migración 020, las variables nuevas, que Vercel las necesita y que hace falta dominio verificado en Resend
- [X] T033 Ejecutar `cd app && npm test && npm run build` y corregir lo que falle
- [ ] T034 Recorrer los 12 escenarios de `specs/019-plans-and-registration/quickstart.md` en ancho de móvil y de escritorio, en ES y EN (necesita la migración aplicada en Supabase)
- [ ] T035 **Requiere a la coach, antes de publicar**: ejecutar `020-registrations.sql` en Supabase; configurar en Vercel titular, IBAN, email y WhatsApp; verificar dominio en Resend; confirmar PAR-Q, preguntas, "Sobre mí" y traducciones (cambios en `app/src/lib/questionnaire.js` y `app/src/lib/strings.js`)

## Dependencies & Execution Order

```text
Setup (T001–T003) → Foundational (T004–T006) → US1 (T007–T008) → US2 (T009–T020) → US3 (T021–T030)
                                                      └──────────→ US4 (T031)
US2 + US3 + US4 → Polish (T032–T035)
```

- US2 usa la portada de US1. US3 usa la tabla, el handler y la vista de US2. US4 solo necesita US1.
- T001 no bloquea el código, pero sí la publicación.
- Dentro de cada historia: migración y librerías → handlers → rutas → pruebas → interfaz.

## Parallel Examples

- Setup: T002, T003
- US2: T009, T010, T012, T020
- US3: T021, T023, T030
- US1 y US4 tocan `home-view.js` y `strings.js`: hacerlas una tras otra.

## Implementation Strategy

- **MVP**: Setup + Foundational + US1 + US2 (ya se puede vender; cuestionarios a mano). US4 es pequeña y conviene publicarla a la vez.
- **Siguiente entrega**: US3.
- No publicar US2 sin T020 y T035.
