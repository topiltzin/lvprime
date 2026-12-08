# Feature Specification: New-Client Onboarding Form

**Feature Branch**: `020-client-onboarding-form`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "este es el formulario que tiene que llenar el usuario después de confirmar el pago y que el coach creará o dará de alta el correo del cliente; como primer paso de onboarding de nuevo cliente tiene que llenar este formato en su aplicación, los datos se almacenan en la base de datos, y cuando lo llene que le llegue un correo al coach" — form: "Entrevista Inicial del Cliente & Cuestionario de Entrenamiento" (LVprime, 2 pages, DOC-20261010-WA0038.pdf).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - New client fills the initial interview on first sign-in (Priority: P1)

A client who has paid and been given access signs in for the first time, sets their own password and is taken straight to the initial interview form. They fill it in on their phone, send it, and only then reach their training area.

**Why this priority**: It is the request itself: without the answers the coach cannot build the program.

**Independent Test**: Sign in as a newly added test client, complete and send the form, and confirm the training area opens and does not ask again.

**Acceptance Scenarios**:

1. **Given** a new client who has not sent the form, **When** they sign in and have set their password, **Then** they see the form and cannot reach other client screens (they can still sign out and change language).
2. **Given** the form with a required answer missing or out of range, **When** they try to send it, **Then** the problem fields are marked and everything already typed stays.
3. **Given** a complete form with consent accepted, **When** they send it, **Then** the answers are saved, they see a thank-you confirmation and can enter their training area.
4. **Given** a client who already sent the form, **When** they sign in again, **Then** the form is not shown.

---

### User Story 2 - Coach is told by email and reads the answers (Priority: P1)

When a client sends the form, the coach receives an email saying who completed it, with a link into the app, where the coach reads the answers and writes their own initial notes.

**Why this priority**: The coach asked for the email, and stored answers are useless if the coach cannot read them.

**Independent Test**: Send a form as a test client, check the coach's inbox, open the client in the coach area, read every answer and save a note.

**Acceptance Scenarios**:

1. **Given** a client sends the form, **When** it is saved, **Then** the coach receives one email with the client's name and a link, containing no health or body data.
2. **Given** a completed form, **When** the coach opens that client, **Then** all answers are shown in the order of the paper form, with unanswered optional questions marked as such.
3. **Given** the answers on screen, **When** the coach writes initial notes and saves, **Then** the notes are kept and the client never sees them.
4. **Given** the email cannot be sent, **When** the client sends the form, **Then** the answers are still saved and the coach can see in the app that the client completed it.

---

### User Story 3 - Coach adds the paid client (Priority: P2)

After confirming the payment, the coach adds the client from their registration using the email they registered with, which creates their access and sends them how to sign in.

**Why this priority**: The coach can already create clients and access by hand, so the onboarding form works without this; it removes retyping and mistakes.

**Independent Test**: From a paid test registration, add the client and confirm they can sign in and land on the form.

**Acceptance Scenarios**:

1. **Given** a paid registration, **When** the coach adds the client, **Then** a client record and sign-in access are created from the registration's name and email, and the client is emailed how to sign in.
2. **Given** that email already has access, **When** the coach tries to add it again, **Then** nothing is duplicated and the coach is told.
3. **Given** a client added by hand without a registration, **When** the coach gives them access, **Then** they are asked to fill the form on first sign-in too.

### Edge Cases

- Clients who already had access before this feature are not blocked or asked to fill the form.
- The connection drops or the page reloads halfway: the client does not lose what they typed, and nothing partial reaches the coach.
- The client taps send twice: one saved form, one email.
- The client cannot take body measurements: those fields can be left empty.
- Decimal values typed with a comma (62,5 kg) are accepted.
- The client has no registration (added by hand): age and gender are asked in the form instead of pre-filled.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A client given access after this feature MUST be asked to complete the form before using any other client screen, after setting their password.
- **FR-002**: The form MUST contain the questions in "Form content", in that order, in Spanish and English.
- **FR-003**: Client name, date and coach MUST be filled automatically. Age and gender MUST NOT be asked when already known from the registration (age is worked out from the date of birth).
- **FR-004**: The form MUST require explicit consent to store health information before it can be sent; this consent, with date, replaces the client's signature. No coach signature is collected.
- **FR-005**: Sent answers MUST be saved with the client, with the date and the version of the questions answered.
- **FR-006**: Saving a form MUST send the coach one email with the client's name and a link, and MUST NOT include any answer.
- **FR-007**: Only the coach MUST be able to read the answers and the coach notes; they MUST NOT be sent in messages or given to the chat assistant.
- **FR-008**: The coach MUST be able to write and edit initial notes (section 7) for each client.
- **FR-009**: The coach MUST be able to delete a client's answers on request; deleting the client deletes them.
- **FR-010**: The privacy notice MUST describe this data and its use.
- **FR-011**: The coach MUST be able to add a client from a paid registration without retyping name or email.
- **FR-012**: The form MUST start with the PAR-Q (provisionally the seven yes/no questions already in use, until the coach supplies their own PAR-Q), followed by the interview, in a single sitting. The questionnaire link emailed after payment MUST no longer be sent; answers already collected through it stay readable by the coach.
- **FR-013**: Any "yes" in the PAR-Q MUST be flagged to the coach in the app, and the client MUST be told to check with a doctor before training.
- **FR-014**: The form MUST show one section per screen with a progress indicator, and let the client go back without losing answers.
- **FR-015**: Body measurement fields MUST show how to take the measurement, as written in "Form content".

### Form content

Required unless marked *(optional)*. Health free-text questions accept "ninguno / none".

1. **Información personal**: 1 Edad; 2 Género (Femenino, Masculino, Prefiero no decir); 3 Altura (cm); 4 Peso (kg). (1 and 2 are asked only when not known.) Medidas corporales en cm *(optional)*: Pecho; Cintura ("mide la parte más estrecha del torso"); Abdomen ("a la altura del ombligo o la zona más prominente"); Cadera ("la parte más ancha de los glúteos"); Muslo ("con el pie apoyado en un banco y el músculo activado"); Pantorrilla; Bíceps.
2. **Actividad física e historial de ejercicio**: 5 ¿Actualmente haces ejercicio de forma regular? (Sí/No); 6 ¿Cuántos días a la semana haces ejercicio actualmente y aproximadamente cuántos minutos por sesión? *(optional if 5 is No; chosen by tapping: días 1–7; minutos menos de 30, 30–45, 45–60, más de 60)*; 7 ¿Qué tipos de ejercicio o actividades físicas haces actualmente? (ej. entrenamiento de fuerza, cardio, correr, ciclismo, natación, flexibilidad, deportes) *(optional if 5 is No)*; 8 ¿Cómo describirías tu nivel de condición física actual? (Principiante, Intermedio, Avanzado); 9 ¿Qué ejercicios o actividades disfrutas especialmente? ¿Hay alguno que no te guste? *(optional)*; 10 ¿Has seguido un programa de entrenamiento estructurado antes? Si es así, ¿de qué tipo y durante cuánto tiempo? *(optional)*.
3. **Objetivos y motivación**: 11 ¿Cuál es tu principal objetivo de fitness? (ej. pérdida de grasa, ganancia muscular, fuerza, resistencia, movilidad, condición general) *(tap options: those examples, plus Otro)*; 12 ¿Qué te gustaría poder hacer o lograr? *(optional)*; 12b ¿Qué te ha frenado antes? *(optional)*; 12c ¿Por qué ahora? *(optional)*.
4. **Preferencias de entrenamiento y disponibilidad**: 13 ¿Qué momento del día te resulta más conveniente para entrenar? *(Mañana, Mediodía, Tarde, Noche, Otro)*; 14 ¿Cuántas veces a la semana te gustaría entrenar idealmente? *(1–7)*; 15 ¿Cuánto tiempo puedes dedicar de forma realista a cada sesión de entrenamiento? *(menos de 30, 30–45, 45–60, más de 60 min)*; 16 ¿Dónde vas a entrenar? (Gimnasio, Casa, Exterior, Otro: texto; several allowed); 17 ¿A qué equipo tienes acceso?
5. **Salud, lesiones y recuperación**: 18 (ahora) ¿Tienes actualmente alguna lesión, dolor, limitación física o condición médica que no hayas mencionado ya en el PAR-Q? Por favor descríbela.; 19 ¿Hay algún movimiento o ejercicio que te cause dolor, molestia, mareo u otros síntomas?; 20 (antes) ¿Has tenido en el pasado alguna lesión o cirugía que pueda afectar tu entrenamiento?; 21 ¿Estás tomando actualmente algún medicamento o recibiendo tratamiento que pueda afectar el ejercicio? Si es así, descríbelo.; 22 Calidad del sueño (Mala, Regular, Buena, Muy buena); 23 Horas/noche *(menos de 5, 5–6, 6–7, 7–8, más de 8)*; 24 Nivel de estrés actual (Bajo, Moderado, Alto).
6. **Nutrición y estilo de vida**: 25 Describe lo que normalmente comes y bebes en un día típico (desayuno, almuerzo, cena, snacks, bebidas).; 26 ¿Tienes alguna alergia alimentaria, intolerancia, restricción dietética o alimentos que evitas?; 27 ¿Cómo describirías tu actividad diaria típica fuera del ejercicio? (ej. mayormente sentado, trabajo activo, mucho caminar); 28 ¿Aproximadamente cuántos pasos das al día, si los registras? *(optional)*.
7. **Notas iniciales** (coach only): Notas / observaciones del coach.

Closing note shown to the client: "Este cuestionario tiene como objetivo apoyar la consulta inicial de fitness. El PAR-Q y cualquier autorización médica requerida deben completarse por separado cuando corresponda."

### Key Entities

- **Onboarding interview**: one per client; answers, consent date, question version, completion date.
- **Coach initial notes**: the coach's observations on that interview; never visible to the client.
- **Client**: existing record with sign-in access; either owes the form or does not.
- **Registration**: existing plan sign-up with payment status; source of name, email, date of birth and gender.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new client can complete and send the form on a phone in under 10 minutes.
- **SC-002**: 100% of sent forms are readable by the coach with every answer, with no retyping from paper or PDF.
- **SC-003**: The coach is emailed within 2 minutes of a form being sent.
- **SC-004**: No answer is ever visible to another client or appears in an email.
- **SC-005**: Adding a paid client takes the coach under 1 minute.

## Assumptions

- One form per client, filled once; repeat check-ins and editing after sending are out of scope.
- Because health answers are readable only by the coach, the client cannot reopen them after sending.
- Body measurements are kept with the interview; feeding them into progress tracking is out of scope.
- The Spanish wording is taken from the coach's PDF with the coach's changes; the tap options, the hip instruction and the English translation need the coach's review.
- Pregnancy and postpartum questions are not included (coach's decision, 2026-12-08), so the one asked by the emailed questionnaire goes away with it.
- The coach will supply their own PAR-Q later; replacing the provisional questions is a content change and does not block this feature. Each saved form records which question version was answered.
- The access email carries the user (their email), a random temporary password and the sign-in link; they must replace it at first sign-in, before the form (coach's decision, 2026-12-08).
- Emails depend on a verified sending domain and the coach's email address being configured.
