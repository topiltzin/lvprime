// PAR-Q and health/lifestyle questions (specs/019 contracts/ui.md), shared by the page and
// the server. The coach confirms the wording before publishing; bump QUESTIONNAIRE_VERSION
// when a question changes, so stored answers stay readable against what was asked.

export const QUESTIONNAIRE_VERSION = 1;
export const MAX_TEXT = 1000;

const yesno = (id, es, en) => ({ id, type: 'yesno', required: true, label: { es, en } });
const text = (id, es, en, required = true) => ({ id, type: 'text', required, label: { es, en } });

export const PARQ = [
  yesno('heart', '¿Algún médico te ha dicho que tienes un problema de corazón y que solo hagas actividad física recomendada por un médico?', 'Has your doctor ever said that you have a heart condition and that you should only do physical activity recommended by a doctor?'),
  yesno('chestPainActive', '¿Sientes dolor en el pecho cuando haces actividad física?', 'Do you feel pain in your chest when you do physical activity?'),
  yesno('chestPainRest', 'En el último mes, ¿has tenido dolor en el pecho sin estar haciendo actividad física?', 'In the past month, have you had chest pain when you were not doing physical activity?'),
  yesno('dizziness', '¿Pierdes el equilibrio por mareos o has perdido el conocimiento alguna vez?', 'Do you lose your balance because of dizziness or do you ever lose consciousness?'),
  yesno('joints', '¿Tienes algún problema de huesos o articulaciones que pueda empeorar al cambiar tu actividad física?', 'Do you have a bone or joint problem that could be made worse by a change in your physical activity?'),
  yesno('bloodPressureMeds', '¿Tu médico te receta actualmente medicamentos para la tensión arterial o el corazón?', 'Is your doctor currently prescribing drugs for your blood pressure or heart condition?'),
  yesno('otherReason', '¿Conoces alguna otra razón por la que no deberías hacer actividad física?', 'Do you know of any other reason why you should not do physical activity?'),
];

export const LIFESTYLE = [
  text('goal', '¿Cuál es tu objetivo principal?', 'What is your main goal?'),
  text('injuries', 'Lesiones, cirugías o dolores actuales (si no tienes, escribe "ninguno")', 'Injuries, surgeries or current pain (if none, write "none")'),
  text('conditions', 'Enfermedades diagnosticadas y medicación', 'Diagnosed conditions and medication'),
  {
    id: 'pregnancy',
    type: 'choice',
    required: true,
    label: { es: 'Embarazo o posparto', en: 'Pregnancy or postpartum' },
    options: [
      { value: 'na', label: { es: 'No aplica', en: 'Not applicable' } },
      { value: 'pregnant', label: { es: 'Estoy embarazada', en: 'I am pregnant' } },
      { value: 'postpartum', label: { es: 'Posparto', en: 'Postpartum' } },
    ],
  },
  text('pregnancyDetail', 'Si estás embarazada o en posparto, cuéntame más', 'If pregnant or postpartum, tell me more', false),
  text('activity', 'Actividad física actual y cuántos días por semana', 'Current physical activity and days per week'),
  text('sleep', '¿Cuántas horas duermes?', 'How many hours do you sleep?'),
  { id: 'stress', type: 'scale', required: true, label: { es: 'Nivel de estrés (1 = bajo, 5 = muy alto)', en: 'Stress level (1 = low, 5 = very high)' } },
  text('diet', 'Alimentación habitual, alergias e intolerancias', 'Usual diet, allergies and intolerances'),
  text('equipment', 'Equipo disponible y dónde entrenas', 'Available equipment and where you train'),
  text('availability', '¿Cuántos días y cuántos minutos puedes entrenar?', 'How many days and minutes can you train?'),
];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function readAnswer(question, value) {
  if (question.type === 'yesno') return typeof value === 'boolean' ? value : undefined;
  if (question.type === 'scale') return Number.isInteger(value) && value >= 1 && value <= 5 ? value : undefined;
  if (question.type === 'choice') return question.options.some((o) => o.value === value) ? value : undefined;
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (trimmed.length > MAX_TEXT) return undefined;
  if (!trimmed) return question.required ? undefined : '';
  return trimmed;
}

/**
 * { fields, parq, lifestyle }: fields names every invalid answer ("parq.heart", or "parq" for
 * an unknown id); parq and lifestyle hold only known, cleaned answers.
 */
export function validateAnswers(parq, lifestyle) {
  const fields = {};
  const clean = (group, questions, answers) => {
    const given = isObject(answers) ? answers : {};
    if (Object.keys(given).some((id) => !questions.some((q) => q.id === id))) fields[group] = 'invalid';
    const out = {};
    for (const question of questions) {
      const value = readAnswer(question, given[question.id]);
      if (value === undefined) fields[`${group}.${question.id}`] = 'invalid';
      else out[question.id] = value;
    }
    return out;
  };
  return { parq: clean('parq', PARQ, parq), lifestyle: clean('lifestyle', LIFESTYLE, lifestyle), fields };
}
