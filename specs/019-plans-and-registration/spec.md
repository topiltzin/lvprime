# Feature Specification: Presentación de planes y registro de clientas

**Feature Branch**: `019-plans-and-registration`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Al abrir la página de LvPrime la clienta ve los 3 planes en venta (38 €, 52 €, 87 €), la trayectoria de la coach en el menú y un registro (nombre, fecha de nacimiento, género, email, teléfono). Al registrarse recibe por correo o WhatsApp los datos de la coach y el IBAN; confirmado el pago recibe un enlace al cuestionario de salud y estilo de vida y al PAR-Q."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver y comparar los planes (Priority: P1)

Una visitante abre la página de LvPrime y ve de inmediato los tres planes, con su precio y lo que incluye cada uno, para decidir cuál le conviene.

**Why this priority**: Es la oferta de venta; sin ella no hay nada que contratar.

**Independent Test**: Abrir la página sin iniciar sesión, desde un móvil, y poder decir qué incluye y cuánto cuesta cada plan.

**Acceptance Scenarios**:

1. **Given** una visitante sin cuenta, **When** abre la página principal, **Then** ve la presentación de los tres planes con precio mensual y contenido.
2. **Given** la presentación de planes, **When** la visitante los compara, **Then** distingue qué agrega cada plan respecto al anterior.
3. **Given** una clienta o la coach con cuenta, **When** quieren entrar a su espacio, **Then** encuentran el acceso para iniciar sesión.

---

### User Story 2 - Registrarse con el plan elegido y recibir los datos de pago (Priority: P1)

Tras ver los planes, la visitante pulsa "¿Ya escogiste tu plan? Regístrate aquí", completa sus datos y recibe un mensaje con los datos de la coach y el IBAN para hacer la transferencia.

**Why this priority**: Convierte el interés en una venta.

**Independent Test**: Registrarse con un correo propio y comprobar que llega el mensaje de pago y que la coach ve el registro.

**Acceptance Scenarios**:

1. **Given** una visitante que eligió un plan, **When** envía nombre, fecha de nacimiento, género, email y teléfono válidos, **Then** ve una confirmación en pantalla y recibe el mensaje con plan, importe, titular, IBAN, concepto de la transferencia y contacto de la coach.
2. **Given** un campo vacío o con formato inválido, **When** intenta enviar, **Then** se indica qué corregir sin perder lo ya escrito.
3. **Given** un registro nuevo, **When** se completa, **Then** la coach recibe un aviso y lo ve como "pendiente de pago".

---

### User Story 3 - Confirmar el pago y completar salud, estilo de vida y PAR-Q (Priority: P2)

La coach comprueba la transferencia en su banco y marca el registro como pagado. La clienta recibe un enlace personal para completar el cuestionario de salud y estilo de vida y el PAR-Q.

**Why this priority**: Es necesario antes de diseñar el programa, pero las primeras ventas podrían gestionarse a mano.

**Independent Test**: Marcar un registro de prueba como pagado, abrir el enlace recibido y enviar los cuestionarios.

**Acceptance Scenarios**:

1. **Given** un registro pendiente, **When** la coach lo marca como pagado, **Then** la clienta recibe el enlace a los cuestionarios.
2. **Given** el enlace recibido, **When** la clienta envía ambos cuestionarios, **Then** la coach recibe aviso y dispone de las respuestas. Las respuestas quedan guardadas automáticamente en la base de datos y la coach las consulta desde su espacio, sin transcribirlas.
3. **Given** alguna respuesta afirmativa en el PAR-Q, **When** se envía, **Then** la clienta ve la recomendación de consultar a su médico y la coach ve el caso destacado.

---

### User Story 4 - Conocer a la coach (Priority: P2)

La visitante abre la sección de trayectoria desde el menú y conoce las credenciales y el enfoque de la coach.

**Why this priority**: Genera confianza para comprar.

**Independent Test**: Abrir el menú, entrar en "Sobre mí" y leer credenciales y enfoque.

**Acceptance Scenarios**:

1. **Given** cualquier punto de la página pública, **When** la visitante usa el menú, **Then** llega a "Sobre mí".
2. **Given** la sección "Sobre mí", **When** la lee, **Then** ve las certificaciones, la formación universitaria, los 15 años de experiencia, a quién se dirige y en qué se enfoca, sin fechas de obtención de los certificados.

### Edge Cases

- El mensaje de pago no puede enviarse: el registro se conserva, la visitante ve cómo contactar a la coach y la coach puede reenviarlo.
- Mismo email registrado dos veces: no se duplica; se reenvían los datos de pago con el plan más reciente.
- Menor de 18 años según la fecha de nacimiento: no se completa el registro y se invita a contactar a la coach.
- Pago que nunca llega: el registro sigue pendiente y la coach puede eliminarlo.
- Marcado como pagado por error o doble pulsación: no se envían enlaces repetidos; la coach puede reenviar o anular el enlace.
- Enlace de cuestionarios caducado o ya usado: se muestra un aviso y cómo pedir uno nuevo.
- Envíos automáticos o abusivos del formulario: se limitan sin estorbar a una visitante normal.

## Requirements *(mandatory)*

### Functional Requirements

**Planes**

- **FR-001**: La página principal MUST mostrar a visitantes sin sesión estos tres planes mensuales:

  | Plan | Precio | Incluye |
  |------|--------|---------|
  | 1 · Esencial | 38 € | Rutina de ejercicio mensual; feedback y dudas por WhatsApp; una llamada al inicio y otra al final |
  | 2 · Rutina + Alimentación | 52 € | Rutina mensual; guía de alimentación mensual; feedback y dudas por WhatsApp; una llamada al inicio y otra al final |
  | 3 · Premium | 87 € | Rutina mensual; plan de alimentación con macros personalizados; feedback y dudas por WhatsApp; una llamada cada 2 semanas |

- **FR-002**: Cada plan MUST ofrecer una acción para registrarse con ese plan preseleccionado, además de la invitación "¿Ya escogiste tu plan? Regístrate aquí".
- **FR-003**: La página MUST conservar un acceso visible a iniciar sesión; quien ya tiene sesión MUST seguir llegando a su espacio como hoy.

**Trayectoria**

- **FR-004**: El menú público MUST incluir una sección "Sobre mí" con: Professional Fitness Coach Level 4 (estándares UE y Reino Unido); certificaciones de Calistenia Level 2 (básico) y Level 3 (intermedio); Licenciatura en Administración y Finanzas; 15 años de experiencia en fitness.
- **FR-005**: "Sobre mí" MUST comunicar el enfoque en mujeres y mamás que quieren motivación y sentirse más fuertes y seguras, y el trabajo de fuerza, movilidad, flexibilidad y control corporal sea cual sea el objetivo individual.
- **FR-006**: La página MUST NOT mostrar cuándo se obtuvo cada certificación.
- **FR-007**: El "40+" que ya tiene el sitio se mantiene sin cambios. La sección "Sobre mí" MUST NOT mencionar edades ni rangos de edad.
- **FR-008**: La presentación de planes, "Sobre mí", el registro, los mensajes y los cuestionarios MUST estar disponibles en español e inglés; los mensajes y cuestionarios MUST usar el idioma en que la clienta se registró.

**Registro y pago**

- **FR-009**: El registro MUST pedir plan, nombre, fecha de nacimiento, género (con opción "prefiero no decirlo"), email y teléfono con prefijo internacional; todos obligatorios y validados.
- **FR-010**: Antes de enviar, la visitante MUST aceptar la política de privacidad.
- **FR-011**: Al registrarse, el sistema MUST enviar automáticamente por email los datos de pago: plan, importe, titular, IBAN, concepto identificable y contacto (email y WhatsApp) de la coach.
- **FR-012**: El IBAN MUST NOT publicarse en la página; solo se entrega a quien se registra.
- **FR-013**: La coach MUST poder ver los registros con su plan, datos de contacto y estado (pendiente de pago, pagado, cuestionarios completados), y recibir aviso de cada registro nuevo.
- **FR-014**: La coach MUST poder marcar un registro como pagado; solo entonces se envía por email el enlace a los cuestionarios. Desde cada registro MUST poder abrir un WhatsApp a la clienta con el mensaje ya redactado.
- **FR-015**: La coach MUST poder reenviar mensajes y eliminar un registro y sus datos.

**Cuestionarios**

- **FR-016**: El enlace MUST ser personal, imposible de adivinar, con caducidad y de un solo envío.
- **FR-017**: La clienta MUST poder completar el PAR-Q y un cuestionario de salud y estilo de vida (historial de salud y lesiones, medicación, embarazo o posparto, actividad actual, sueño, estrés, alimentación, objetivos, equipo y disponibilidad).
- **FR-018**: Antes de enviar datos de salud, la clienta MUST dar su consentimiento explícito; el PAR-Q MUST incluir declaración de veracidad con fecha.
- **FR-019**: Las respuestas MUST guardarse automáticamente, vinculadas a su registro. Las respuestas de salud MUST ser visibles solo para la coach y MUST NOT viajar en emails ni mensajes.
- **FR-020**: La política de privacidad MUST describir, en español e inglés, los datos recogidos en el registro y los cuestionarios.

### Key Entities

- **Plan**: nombre, precio mensual, lo que incluye.
- **Registro**: datos personales, plan elegido (con su precio en ese momento), fecha, idioma, estado y consentimiento. Es el origen de una futura ficha de clienta.
- **Enlace de cuestionario**: vinculado a un registro pagado; caducidad y uso.
- **Respuestas**: PAR-Q y salud/estilo de vida de una clienta, con fecha y consentimiento.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Una visitante puede identificar precio y contenido de los tres planes en menos de 1 minuto desde un móvil.
- **SC-002**: El registro se completa en menos de 2 minutos.
- **SC-003**: El 95 % de los mensajes de pago y de cuestionarios llegan en menos de 5 minutos.
- **SC-004**: Confirmar un pago le toma a la coach menos de 30 segundos.
- **SC-005**: Al menos 9 de cada 10 clientas con pago confirmado completan los cuestionarios sin pedir ayuda.
- **SC-006**: Ninguna respuesta de salud es accesible sin el enlace personal (para enviarla) o la sesión de la coach (para leerla).

## Assumptions

- La coach revisará las traducciones al inglés antes de publicar.
- Los precios son por un mes de servicio, en euros; no hay cobro automático ni renovación. La renovación se acuerda directamente con la coach.
- El pago es solo por transferencia y se verifica a mano; no hay pasarela de pago.
- El envío automático es por email; WhatsApp se usa desde el teléfono de la coach (mensaje preparado), sin envío automático en esta versión.
- Las llamadas y las consultas por WhatsApp se gestionan fuera del sistema.
- Los nombres de los planes son propuestos y la coach puede cambiarlos.
- Las preguntas de salud y estilo de vida son una propuesta que la coach revisará; el PAR-Q es el cuestionario estándar.
- La coach proporcionará titular, IBAN, email y WhatsApp antes de publicar.
- Registrarse no crea una cuenta de acceso; la coach da de alta y acceso como hoy.
- La constitución del proyecto limita los datos de clientas a tres archivos por clienta; registros y datos de salud no encajan ahí y habrá que enmendarla antes o durante la planificación.
