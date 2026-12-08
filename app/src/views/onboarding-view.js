import { getOwnOnboarding, submitOnboarding } from '../api-client.js';
import { element, formField } from '../components/form-field.js';
import { formatDate } from '../lib/format.js';
import { getLang, t } from '../lib/i18n.js';
import { CLOSING_NOTE, isRequired, MAX_TEXT, PARQ_NO, PARQ_YES, questionsFor, readValue, SECTIONS } from '../lib/onboarding.js';

// The new client's first step (specs/020): one section per screen. What is typed is kept
// in this tab (sessionStorage) so a reload or a language change loses nothing.

const isGroup = (question) => ['yesno', 'choice', 'multi'].includes(question.type);

// Radios or checkboxes in a fieldset, shaped like formField().
function groupField(question, lang, value, onChange) {
  const wrap = element('fieldset', 'public-field onboarding-group');
  wrap.appendChild(element('legend', '', question.label[lang]));
  const options = question.type === 'yesno'
    ? [[true, t('quiz.yes')], [false, t('quiz.no')]]
    : question.options.map((o) => [o.value, o.label[lang]]);
  const multi = question.type === 'multi';
  const inputs = options.map(([optionValue, text]) => {
    const label = element('label', 'onboarding-option');
    const input = Object.assign(document.createElement('input'), { type: multi ? 'checkbox' : 'radio', name: question.id });
    input.checked = multi ? (value || []).includes(optionValue) : value === optionValue;
    input.addEventListener('change', () => {
      onChange(multi ? options.filter((_, i) => inputs[i].checked).map(([v]) => v) : optionValue);
    });
    label.append(input, element('span', '', text));
    return input;
  });
  const list = element('div', 'onboarding-options');
  list.append(...inputs.map((input) => input.parentElement));
  const error = element('p', 'field-error');
  error.setAttribute('aria-live', 'polite');
  wrap.append(list, error);
  return { wrap, control: inputs[0], setError: (message) => { error.textContent = message || ''; } };
}

function textField(question, lang, value, onChange) {
  const long = question.type === 'text' && !question.short;
  const control = document.createElement(long ? 'textarea' : 'input');
  if (long) Object.assign(control, { rows: 2, maxLength: MAX_TEXT });
  else if (question.type === 'number') Object.assign(control, { type: 'text', inputMode: 'decimal' });
  else Object.assign(control, { type: 'text', maxLength: MAX_TEXT });
  control.value = value ?? '';
  control.addEventListener('input', () => onChange(control.value));
  const optional = !question.required && !question.requiredIf;
  const field = formField(question.id, `${question.label[lang]}${optional ? ` (${t('onb.optional')})` : ''}`, control);
  if (question.hint) field.wrap.insertBefore(element('p', 'onboarding-hint', question.hint[lang]), control);
  return field;
}

/** Resolves once the form has been sent (or none is owed), so the caller can reload. */
export async function renderOnboarding(container, session) {
  container.removeAttribute('aria-busy');
  let info;
  try {
    info = await getOwnOnboarding();
  } catch {
    container.replaceChildren(element('p', 'field-error', t('onb.loadFailed')));
    return new Promise(() => {});
  }
  if (!info.required) return undefined;

  const lang = getLang();
  const storageKey = `lvp-onboarding:${session.slug}`;
  let draft = { step: 0, answers: {}, consent: false };
  try {
    draft = { ...draft, ...JSON.parse(sessionStorage.getItem(storageKey) || '{}') };
  } catch {
    // A broken draft just starts again.
  }
  const save = () => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(draft));
    } catch {
      // Private mode: the form still works, without the reload safety net.
    }
  };
  // Skip a section whose questions are all known already.
  const sections = SECTIONS.filter((section) => questionsFor(section, info.known).length);

  return new Promise((resolve) => {
    const done = (parqFlag) => {
      sessionStorage.removeItem(storageKey);
      const box = element('div', 'public-done public-page');
      box.setAttribute('role', 'status');
      const next = element('button', 'home-button', t('onb.continue'));
      next.type = 'button';
      next.addEventListener('click', () => resolve());
      box.append(
        element('h1', '', t('onb.done.title')),
        element('p', '', t('onb.done.text')),
        element('p', parqFlag ? 'onboarding-warning' : '', (parqFlag ? PARQ_YES : PARQ_NO)[lang]),
        next,
      );
      container.replaceChildren(box);
      window.scrollTo(0, 0);
    };

    const show = (serverInvalid = {}) => {
      draft.step = Math.max(0, Math.min(draft.step, sections.length - 1));
      const section = sections[draft.step];
      const last = draft.step === sections.length - 1;

      const page = element('div', 'public-page');
      const progress = Object.assign(document.createElement('progress'), { max: sections.length, value: draft.step + 1 });
      progress.className = 'onboarding-progress';
      progress.setAttribute('aria-label', t('onb.step', { step: draft.step + 1, total: sections.length }));
      page.append(element('h1', '', t('onb.title')));
      if (draft.step === 0) {
        page.append(element('p', '', t('onb.intro', { name: (info.name || '').split(/\s+/)[0] })));
        page.append(element('p', 'reg-meta', `${info.name} · ${formatDate(new Date().toISOString().slice(0, 10))} · ${t('onb.coach')}: LvPrime`));
      }
      page.append(element('p', 'reg-meta', t('onb.step', { step: draft.step + 1, total: sections.length })), progress);
      page.append(element('h2', '', section.title[lang]), ...(section.intro || []).map((p) => element('p', 'onboarding-hint', p[lang])));

      const form = element('form', 'feedback-form public-form');
      form.noValidate = true;
      const fields = questionsFor(section, info.known).map((question) => {
        const onChange = (value) => {
          draft.answers[question.id] = value;
          save();
        };
        const make = isGroup(question) ? groupField : textField;
        const field = make(question, lang, draft.answers[question.id], onChange);
        if (serverInvalid[question.id]) field.setError(t('onb.invalid'));
        form.appendChild(field.wrap);
        return { question, field };
      });

      let consentField = null;
      let consentBox = null;
      if (last) {
        consentBox = Object.assign(document.createElement('input'), { type: 'checkbox', checked: draft.consent });
        consentBox.addEventListener('change', () => {
          draft.consent = consentBox.checked;
          save();
        });
        consentField = formField('consent', t('quiz.consent'), consentBox);
        consentField.wrap.classList.add('public-field--check');
        const privacy = element('a', 'public-privacy-link', t('register.privacyLink'));
        Object.assign(privacy, { href: '/privacy', target: '_blank', rel: 'noopener' });
        consentField.wrap.appendChild(privacy);
        form.append(element('p', 'onboarding-hint', CLOSING_NOTE[lang]), consentField.wrap);
      }

      const formError = element('p', 'field-error');
      formError.setAttribute('role', 'alert');
      const actions = element('div', 'reg-actions');
      const back = element('button', 'home-button home-button--quiet', t('onb.back'));
      back.type = 'button';
      back.hidden = draft.step === 0;
      back.addEventListener('click', () => {
        draft.step -= 1;
        save();
        show();
      });
      const submit = element('button', 'home-button', t(last ? 'onb.submit' : 'onb.next'));
      submit.type = 'submit';
      actions.append(back, submit);
      form.append(formError, actions);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        let firstInvalid = null;
        for (const { question, field } of fields) {
          const value = readValue(question, draft.answers[question.id]);
          let message = '';
          if (value === undefined) message = question.type === 'number' ? t('onb.range', question) : t('onb.invalid');
          else if (value === '' && isRequired(question, draft.answers)) message = t('quiz.required');
          field.setError(message);
          if (message) firstInvalid ??= field.control;
        }
        if (consentField) {
          consentField.setError(consentBox.checked ? '' : t('quiz.consentRequired'));
          if (!consentBox.checked) firstInvalid ??= consentBox;
        }
        formError.textContent = firstInvalid ? t('quiz.missing') : '';
        if (firstInvalid) {
          firstInvalid.focus();
          return;
        }
        if (!last) {
          draft.step += 1;
          save();
          show();
          return;
        }

        submit.disabled = true;
        submit.textContent = t('quiz.sending');
        try {
          const result = await submitOnboarding({ answers: draft.answers, consent: true, lang });
          done(result.parqFlag);
        } catch (err) {
          if (err.status === 409) return resolve(); // already sent from another tab
          // Take the client to the first section the server did not accept.
          const index = err.fields ? sections.findIndex((s) => s.questions.some((question) => err.fields[question.id])) : -1;
          if (index >= 0) {
            draft.step = index;
            save();
            show(err.fields);
            return;
          }
          formError.textContent = t('quiz.failed');
          submit.disabled = false;
          submit.textContent = t('onb.submit');
        }
      });

      page.appendChild(form);
      container.replaceChildren(page);
      window.scrollTo(0, 0);
    };

    show();
  });
}
