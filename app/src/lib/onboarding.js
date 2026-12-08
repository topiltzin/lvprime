// The new-client onboarding form (specs/020): PAR-Q first, then the coach's initial
// interview. Shared by the page, the server and the coach view. Wording from the coach's
// PDFs; bump ONBOARDING_VERSION when a question changes.

import { PARQ } from './questionnaire.js';

export const ONBOARDING_VERSION = 1;
export const MAX_TEXT = 1000;

const L = (es, en) => ({ es, en });
const opt = (value, es, en = es) => ({ value, label: L(es, en) });
const q = (type, id, es, en, extra = {}) => ({ id, type, required: true, label: L(es, en), ...extra });
const optional = { required: false };
const other = (id, extra = {}) => q('text', id, 'Si es "Otro", ¿cuál?', 'If "Other", which?', { required: false, short: true, ...extra });
const days = [1, 2, 3, 4, 5, 6, 7].map((n) => opt(String(n), String(n)));
const minutes = [opt('<30', 'Menos de 30 min', 'Under 30 min'), opt('30-45', '30–45 min'), opt('45-60', '45–60 min'), opt('>60', 'Más de 60 min', 'Over 60 min')];
const cm = (id, es, en, hint) => q('number', id, es, en, { required: false, min: 10, max: 250, hint });
// Questions 6 and 7 only apply to someone who already exercises.
const ifActive = { requiredIf: { id: 'regular', value: true } };

export const SECTIONS = [
  {
    id: 'parq',
    title: L('PAR-Q: preparación para la actividad física', 'PAR-Q: physical activity readiness'),
    intro: [
      L(
        'La actividad física regular es divertida y saludable, y ser más activo es seguro para la mayoría. Aun así, algunas personas deben consultar a su médico antes de empezar. Lee cada pregunta con atención y responde con sinceridad.',
        'Regular physical activity is fun and healthy, and being more active is safe for most people. However, some individuals may need to check with their doctor before they start. Please read each question carefully and answer honestly.',
      ),
      L(
        'Si tienes 70 años o más y no sueles hacer actividad, consulta antes a tu médico. Si no te encuentras bien por una enfermedad temporal (resfriado, fiebre), espera a recuperarte. Si estás o puedes estar embarazada, habla con tu médico antes de aumentar tu actividad.',
        'If you are 70 or older and not used to being active, check with your doctor first. If you are not feeling well because of a temporary illness such as a cold or a fever, wait until you feel better. If you are or may be pregnant, talk to your doctor before becoming more active.',
      ),
    ],
    questions: [
      ...PARQ,
      q('text', 'comments', 'Comentarios (si respondiste sí a la 7, explica el motivo)', 'Comments (if you answered yes to 7, add details)', optional),
    ],
  },
  {
    id: 'personal',
    title: L('Información personal', 'Personal information'),
    questions: [
      q('number', 'age', 'Edad (años)', 'Age (years)', { min: 15, max: 99, unlessKnown: true }),
      q('choice', 'gender', 'Género', 'Gender', { unlessKnown: true, options: [opt('female', 'Femenino', 'Female'), opt('male', 'Masculino', 'Male'), opt('undisclosed', 'Prefiero no decir', 'Prefer not to say')] }),
      q('number', 'height', 'Altura (cm)', 'Height (cm)', { min: 100, max: 230 }),
      q('number', 'weight', 'Peso (kg)', 'Weight (kg)', { min: 30, max: 250 }),
    ],
  },
  {
    id: 'measurements',
    title: L('Medidas corporales (cm)', 'Body measurements (cm)'),
    intro: [L('Son opcionales. Si puedes, toma las medidas con una cinta métrica.', 'These are optional. If you can, take them with a tape measure.')],
    questions: [
      cm('chest', 'Pecho', 'Chest'),
      cm('waist', 'Cintura', 'Waist', L('Mide la parte más estrecha del torso.', 'Measure the narrowest part of your torso.')),
      cm('abdomen', 'Abdomen', 'Abdomen', L('A la altura del ombligo o la zona más prominente.', 'At navel height or the most prominent area.')),
      cm('hips', 'Cadera', 'Hips', L('La parte más ancha de los glúteos.', 'The widest part of your glutes.')),
      cm('thigh', 'Muslo', 'Thigh', L('Con el pie apoyado en un banco y el músculo activado.', 'With your foot on a bench and the muscle engaged.')),
      cm('calf', 'Pantorrilla', 'Calf'),
      cm('biceps', 'Bíceps', 'Biceps'),
    ],
  },
  {
    id: 'activity',
    title: L('Actividad física e historial de ejercicio', 'Physical activity and exercise history'),
    questions: [
      q('yesno', 'regular', '¿Actualmente haces ejercicio de forma regular?', 'Do you currently exercise regularly?'),
      q('choice', 'currentDays', '¿Cuántos días a la semana haces ejercicio actualmente?', 'How many days a week do you exercise now?', { required: false, options: days, ...ifActive }),
      q('choice', 'currentMinutes', '¿Cuántos minutos por sesión, aproximadamente?', 'About how many minutes per session?', { required: false, options: minutes, ...ifActive }),
      q('text', 'currentTypes', '¿Qué tipos de ejercicio o actividades físicas haces actualmente? (ej. fuerza, cardio, correr, ciclismo, natación, flexibilidad, deportes)', 'What kinds of exercise or physical activity do you do now? (e.g. strength, cardio, running, cycling, swimming, flexibility, sports)', { required: false, ...ifActive }),
      q('choice', 'level', '¿Cómo describirías tu nivel de condición física actual?', 'How would you describe your current fitness level?', { options: [opt('beginner', 'Principiante', 'Beginner'), opt('intermediate', 'Intermedio', 'Intermediate'), opt('advanced', 'Avanzado', 'Advanced')] }),
      q('text', 'enjoy', '¿Qué ejercicios o actividades disfrutas especialmente? ¿Hay alguno que no te guste?', 'Which exercises or activities do you enjoy? Any you dislike?', optional),
      q('text', 'pastPrograms', '¿Has seguido un programa de entrenamiento estructurado antes? Si es así, ¿de qué tipo y durante cuánto tiempo?', 'Have you followed a structured training program before? If so, what kind and for how long?', optional),
    ],
  },
  {
    id: 'goals',
    title: L('Objetivos y motivación', 'Goals and motivation'),
    questions: [
      q('choice', 'goal', '¿Cuál es tu principal objetivo de fitness?', 'What is your main fitness goal?', { options: [opt('fatLoss', 'Pérdida de grasa', 'Fat loss'), opt('muscle', 'Ganancia muscular', 'Muscle gain'), opt('strength', 'Fuerza', 'Strength'), opt('endurance', 'Resistencia', 'Endurance'), opt('mobility', 'Movilidad', 'Mobility'), opt('general', 'Condición general', 'General fitness'), opt('other', 'Otro', 'Other')] }),
      other('goalOther'),
      q('text', 'wish', '¿Qué te gustaría poder hacer o lograr?', 'What would you like to be able to do or achieve?', optional),
      q('text', 'obstacles', '¿Qué te ha frenado antes?', 'What has held you back before?', optional),
      q('text', 'whyNow', '¿Por qué ahora?', 'Why now?', optional),
    ],
  },
  {
    id: 'preferences',
    title: L('Preferencias de entrenamiento y disponibilidad', 'Training preferences and availability'),
    questions: [
      q('choice', 'timeOfDay', '¿Qué momento del día te resulta más conveniente para entrenar?', 'What time of day suits you best?', { options: [opt('morning', 'Mañana', 'Morning'), opt('midday', 'Mediodía', 'Midday'), opt('afternoon', 'Tarde', 'Afternoon'), opt('night', 'Noche', 'Evening'), opt('other', 'Otro', 'Other')] }),
      other('timeOther'),
      q('choice', 'idealDays', '¿Cuántas veces a la semana te gustaría entrenar idealmente?', 'Ideally, how many times a week would you like to train?', { options: days }),
      q('choice', 'sessionMinutes', '¿Cuánto tiempo puedes dedicar de forma realista a cada sesión?', 'How long can you realistically give each session?', { options: minutes }),
      q('multi', 'place', '¿Dónde vas a entrenar?', 'Where will you train?', { options: [opt('gym', 'Gimnasio', 'Gym'), opt('home', 'Casa', 'Home'), opt('outdoors', 'Exterior', 'Outdoors'), opt('other', 'Otro', 'Other')] }),
      other('placeOther'),
      q('text', 'equipment', '¿A qué equipo tienes acceso?', 'What equipment do you have access to?'),
    ],
  },
  {
    id: 'health',
    title: L('Salud, lesiones y recuperación', 'Health, injuries and recovery'),
    intro: [L('Si no tienes nada que contar, escribe "ninguno".', 'If there is nothing to report, write "none".')],
    questions: [
      q('text', 'currentIssues', '¿Tienes actualmente alguna lesión, dolor, limitación física o condición médica que no hayas mencionado ya en el PAR-Q? Descríbela.', 'Do you currently have an injury, pain, physical limitation or medical condition not already mentioned in the PAR-Q? Describe it.'),
      q('text', 'painMoves', '¿Hay algún movimiento o ejercicio que te cause dolor, molestia, mareo u otros síntomas?', 'Does any movement or exercise cause you pain, discomfort, dizziness or other symptoms?'),
      q('text', 'pastInjuries', '¿Has tenido en el pasado alguna lesión o cirugía que pueda afectar tu entrenamiento?', 'Have you had a past injury or surgery that could affect your training?'),
      q('text', 'medication', '¿Estás tomando algún medicamento o recibiendo tratamiento que pueda afectar el ejercicio? Descríbelo.', 'Are you taking medication or receiving treatment that could affect exercise? Describe it.'),
      q('choice', 'sleepQuality', 'Calidad del sueño', 'Sleep quality', { options: [opt('poor', 'Mala', 'Poor'), opt('fair', 'Regular', 'Fair'), opt('good', 'Buena', 'Good'), opt('veryGood', 'Muy buena', 'Very good')] }),
      q('choice', 'sleepHours', 'Horas de sueño por noche', 'Hours of sleep per night', { options: [opt('<5', 'Menos de 5', 'Under 5'), opt('5-6', '5–6'), opt('6-7', '6–7'), opt('7-8', '7–8'), opt('>8', 'Más de 8', 'Over 8')] }),
      q('choice', 'stress', 'Nivel de estrés actual', 'Current stress level', { options: [opt('low', 'Bajo', 'Low'), opt('moderate', 'Moderado', 'Moderate'), opt('high', 'Alto', 'High')] }),
    ],
  },
  {
    id: 'nutrition',
    title: L('Nutrición y estilo de vida', 'Nutrition and lifestyle'),
    questions: [
      q('text', 'typicalDay', 'Describe lo que normalmente comes y bebes en un día típico (desayuno, almuerzo, cena, snacks, bebidas).', 'Describe what you usually eat and drink on a typical day (breakfast, lunch, dinner, snacks, drinks).'),
      q('text', 'allergies', '¿Tienes alguna alergia alimentaria, intolerancia, restricción dietética o alimentos que evitas?', 'Any food allergies, intolerances, dietary restrictions or foods you avoid?'),
      q('text', 'dailyActivity', '¿Cómo describirías tu actividad diaria fuera del ejercicio? (ej. mayormente sentado, trabajo activo, mucho caminar)', 'How would you describe your daily activity outside exercise? (e.g. mostly sitting, active job, lots of walking)'),
      q('number', 'steps', '¿Cuántos pasos das al día, si los registras?', 'About how many steps a day, if you track them?', { required: false, min: 0, max: 100000 }),
    ],
  },
];

// Shown after the PAR-Q, from the coach's PDF.
export const PARQ_YES = L(
  'Has respondido sí a alguna pregunta del PAR-Q: habla con tu médico ANTES de aumentar tu actividad física y dile a qué preguntas respondiste sí.',
  'You answered yes to one or more PAR-Q questions: talk to your doctor BEFORE becoming more physically active, and tell them which questions you answered yes to.',
);
export const PARQ_NO = L(
  'Has respondido no a todo el PAR-Q: puedes empezar a ser más activo, poco a poco. Aun así, se recomienda que un profesional te mida la tensión antes.',
  'You answered no to every PAR-Q question: you can start becoming more active, slowly and gradually. It is still recommended that a qualified professional checks your blood pressure first.',
);
export const CLOSING_NOTE = L(
  'Este cuestionario apoya la consulta inicial de fitness. El PAR-Q es válido como máximo 12 meses y deja de serlo si tu salud cambia: avisa a tu entrenador.',
  'This questionnaire supports your initial fitness consultation. The PAR-Q is valid for 12 months at most and stops being valid if your health changes: tell your coach.',
);

/** The questions to ask, leaving out what is already known ({ age, gender }). */
export const questionsFor = (section, known = {}) => section.questions.filter((question) => !(question.unlessKnown && known[question.id] != null));

export const isRequired = (question, answers) => question.requiredIf
  ? answers[question.requiredIf.id] === question.requiredIf.value
  : question.required;

/** The cleaned value; '' when left empty; undefined when it is not acceptable. */
export function readValue(question, value) {
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return '';
  const allowed = (v) => question.options.some((o) => o.value === v);
  if (question.type === 'yesno') return typeof value === 'boolean' ? value : undefined;
  if (question.type === 'choice') return allowed(value) ? value : undefined;
  if (question.type === 'multi') return Array.isArray(value) && value.every(allowed) ? [...new Set(value)] : undefined;
  if (question.type === 'number') {
    const number = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
    return Number.isFinite(number) && number >= question.min && number <= question.max ? number : undefined;
  }
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text.length > MAX_TEXT ? undefined : text;
}

/** { answers, fields }: cleaned answers, and the id of every missing or invalid one. */
export function validateOnboarding(given, known = {}) {
  const input = given && typeof given === 'object' && !Array.isArray(given) ? given : {};
  const answers = {};
  const fields = {};
  for (const section of SECTIONS) {
    for (const question of questionsFor(section, known)) {
      const value = readValue(question, input[question.id]);
      if (value === undefined || (value === '' && isRequired(question, answers))) fields[question.id] = 'invalid';
      else if (value !== '') answers[question.id] = value;
    }
  }
  return { answers, fields };
}

export const hasParqYes = (answers) => PARQ.some((question) => answers[question.id] === true);

/** An answer as the coach reads it; '' when unanswered. */
export function displayValue(question, value, lang) {
  if (value === undefined) return '';
  const label = (v) => question.options.find((o) => o.value === v)?.label[lang] ?? v;
  if (question.type === 'yesno') return value ? (lang === 'es' ? 'Sí' : 'Yes') : 'No';
  if (question.type === 'choice') return label(value);
  if (question.type === 'multi') return value.map(label).join(', ');
  return String(value);
}
