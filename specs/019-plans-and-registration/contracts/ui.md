# Interfaz

## Portada (sin sesión)

- Menú: **Planes · Sobre mí · Registro · ES/EN · Iniciar sesión**. Se mantiene "Entrenamiento personal · 40+" bajo el logo.
- Orden: presentación breve, 3 planes, "Sobre mí", "¿Ya escogiste tu plan? Regístrate aquí" con el formulario.
- Cada plan tiene un botón que preselecciona el plan y baja al formulario.
- Tras enviar: confirmación "Revisa tu correo (también spam)" o, si falló el envío, cómo contactar.

## "Sobre mí" (borrador; sin edades ni fechas de certificados)

> Soy entrenadora personal con 15 años de experiencia en fitness. Acompaño a mujeres y mamás que quieren motivación y sentirse más fuertes y seguras. Sea cual sea tu objetivo, trabajamos fuerza, movilidad, flexibilidad y control del cuerpo.
>
> - Professional Fitness Coach Level 4 (estándares UE y Reino Unido)
> - Calistenia Level 2 (básico) y Level 3 (intermedio)
> - Licenciada en Administración y Finanzas

## Cuestionario (`#/cuestionario/<token>`)

PAR-Q (sí/no, todas obligatorias):
1. ¿Algún médico te ha dicho que tienes un problema de corazón y que solo hagas actividad física recomendada por un médico?
2. ¿Sientes dolor en el pecho cuando haces actividad física?
3. En el último mes, ¿has tenido dolor en el pecho sin estar haciendo actividad física?
4. ¿Pierdes el equilibrio por mareos o has perdido el conocimiento alguna vez?
5. ¿Tienes algún problema de huesos o articulaciones que pueda empeorar al cambiar tu actividad física?
6. ¿Tu médico te receta actualmente medicamentos para la tensión arterial o el corazón?
7. ¿Conoces alguna otra razón por la que no deberías hacer actividad física?

Salud y estilo de vida (texto salvo indicación):
1. Objetivo principal
2. Lesiones, cirugías o dolores actuales
3. Enfermedades diagnosticadas y medicación
4. Embarazo o posparto (no aplica / embarazada / posparto, con detalles)
5. Actividad física actual y días por semana
6. Horas de sueño
7. Nivel de estrés (1–5)
8. Alimentación habitual, alergias e intolerancias
9. Equipo disponible y lugar de entrenamiento
10. Días y minutos disponibles

Cierre: casilla de consentimiento para tratar datos de salud y declaración de que las respuestas son ciertas. Con algún "sí" en el PAR-Q, la confirmación recomienda consultar al médico antes de empezar.

## Registros (coach, `#/registrations`)

Lista con nombre, plan, importe, concepto, estado, avisos ("email no enviado", "revisar PAR-Q"). Detalle con contacto, respuestas y acciones: marcar pagado, reenviar, WhatsApp, anular enlace, eliminar (con confirmación dentro de la página).
