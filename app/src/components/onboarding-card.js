import { deleteOnboarding, getOnboarding, saveOnboardingNotes } from '../api-client.js';
import { element } from './form-field.js';
import { formatDate } from '../lib/format.js';
import { getLang, t } from '../lib/i18n.js';
import { displayValue, SECTIONS } from '../lib/onboarding.js';

// The coach's view of a client's onboarding form (specs/020): answers in the order of the
// paper form, initial notes, and deletion on request.

function button(className, text, onClick) {
  const el = element('button', className, text);
  el.type = 'button';
  el.addEventListener('click', onClick);
  return el;
}

// Two steps inside the page instead of a browser confirm().
function deleteControl(label, confirmLabel, run, onError) {
  const wrap = element('div', 'reg-actions');
  const remove = button('home-button home-button--danger', label, () => ask(true));
  const confirm = button('home-button home-button--danger', confirmLabel, async () => {
    confirm.disabled = true;
    try {
      await run();
    } catch {
      onError();
      confirm.disabled = false;
    }
  });
  const cancel = button('home-button home-button--quiet', t('common.cancel'), () => ask(false));
  const ask = (asking) => {
    remove.hidden = asking;
    confirm.hidden = cancel.hidden = !asking;
  };
  ask(false);
  wrap.append(remove, confirm, cancel);
  return wrap;
}

function fill(card, slug, data) {
  if (data.status === 'none') return card.remove();
  const lang = getLang();
  const completed = data.status === 'completed';
  const summary = element('summary', '', t('onb.card.title'));
  const badges = element('span', 'reg-badges');
  badges.appendChild(element('span', `reg-badge reg-badge--${completed ? 'completed' : 'pending'}`, completed ? `${t('onb.card.completed')} ${formatDate(data.completedAt.slice(0, 10))}` : t('onb.card.pending')));
  if (data.parqFlag) badges.appendChild(element('span', 'reg-badge reg-badge--warning', t('reg.parqFlag')));
  summary.appendChild(badges);

  const status = element('p', 'reg-message');
  status.setAttribute('role', 'status');
  const failed = () => { status.textContent = t('reg.actionFailed'); };
  const body = element('div', 'onboarding-card__body');

  if (completed) {
    for (const section of SECTIONS) {
      const wrap = element('section', 'reg-answers');
      wrap.appendChild(element('h3', '', section.title[lang]));
      const list = element('dl');
      for (const question of section.questions) {
        const value = data.answers?.[question.id];
        const shown = displayValue(question, value, lang);
        const flagged = section.id === 'parq' && value === true;
        list.append(element('dt', '', question.label[lang]), element('dd', flagged ? 'is-flagged' : '', shown || t('onb.card.noAnswer')));
      }
      wrap.appendChild(list);
      body.appendChild(wrap);
    }
  }

  const label = element('label', '', t('onb.card.notes'));
  const notes = Object.assign(document.createElement('textarea'), { rows: 5, maxLength: 5000, value: data.coachNotes, id: 'onboarding-notes' });
  label.htmlFor = notes.id;
  const saveNotes = button('home-button', t('onb.card.saveNotes'), async () => {
    saveNotes.disabled = true;
    try {
      await saveOnboardingNotes(slug, notes.value);
      status.textContent = t('onb.card.notesSaved');
    } catch {
      failed();
    }
    saveNotes.disabled = false;
  });
  const field = element('div', 'public-field onboarding-notes');
  field.append(label, notes, saveNotes);
  body.append(
    field,
    status,
    deleteControl(
      t(completed ? 'onb.card.delete' : 'onb.card.waive'),
      t(completed ? 'onb.card.deleteConfirm' : 'onb.card.waiveConfirm'),
      async () => fill(card, slug, await deleteOnboarding(slug)),
      failed,
    ),
  );
  card.replaceChildren(summary, body);
}

/** A card that loads itself; it stays hidden for clients who were never asked. */
export function renderOnboardingCard(slug) {
  const card = element('details', 'card onboarding-card');
  card.hidden = true;
  getOnboarding(slug)
    .then((data) => {
      card.hidden = false;
      fill(card, slug, data);
    })
    .catch(() => {}); // secondary to the client page, e.g. before the 021 migration
  return card;
}
