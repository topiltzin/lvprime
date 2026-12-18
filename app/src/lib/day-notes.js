// The per-day notepad's starting text: one line per exercise for the customer to finish
// ("Goblet squat — 3x12: ") so they never have to remember what the day held.

/** Separates one exercise's notes from the next. */
export const NOTE_DIVIDER = '____________________';

const DEFAULT_LABELS = { effort: 'Esfuerzo', rir: 'RIR' };

/**
 * The exercise list as editable lines, each followed by a line for how hard it felt
 * (effort 1-10) and the reps left in reserve, then a divider; '' without exercises.
 */
export function notepadPrefill(day, labels = DEFAULT_LABELS) {
  return (day.exercises || [])
    .map(
      (e) =>
        `${e.name}${e.setsReps ? ` — ${e.setsReps}` : ''}: \n${labels.effort}: ____ ${labels.rir}: ____\n${NOTE_DIVIDER}`
    )
    .join('\n');
}

/** What the notepad opens with: the saved note when there is one, else the exercise list. */
export function notepadStartText(day, entry, labels = DEFAULT_LABELS) {
  const saved = (entry?.notes || '').trim();
  return saved || notepadPrefill(day, labels);
}
