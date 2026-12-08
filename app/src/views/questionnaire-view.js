import { openQuestionnaire, submitQuestionnaire } from '../api-client.js';
import { element, formField, select } from '../components/form-field.js';
import { getLang, t, useLang } from '../lib/i18n.js';
import { translateShell } from '../components/lang-switch.js';
import { LIFESTYLE, MAX_TEXT, PARQ } from '../lib/questionnaire.js';

// The personal questionnaire link (#/cuestionario/<token>, specs/019). Works signed out,
// in the language the client registered in.

function notice(container, titleKey, ...textKeys) {
  const box = element('div', 'public-done public-page');
  box.setAttribute('role', 'status');
  box.append(element('h1', '', t(titleKey)), ...textKeys.map((key) => element('p', '', t(key))));
  container.replaceChildren(box);
  window.scrollTo(0, 0);
}

function control(question, lang) {
  if (question.type === 'yesno') return select(t('quiz.choose'), [['yes', t('quiz.yes')], ['no', t('quiz.no')]]);
  if (question.type === 'scale') return select(t('quiz.choose'), [1, 2, 3, 4, 5].map((n) => [String(n), String(n)]));
  if (question.type === 'choice') return select(t('quiz.choose'), question.options.map((o) => [o.value, o.label[lang]]));
  return Object.assign(document.createElement('textarea'), { rows: 2, maxLength: MAX_TEXT });
}

function answer(question, value) {
  if (!value) return question.type === 'text' ? '' : undefined;
  if (question.type === 'yesno') return value === 'yes';
  if (question.type === 'scale') return Number(value);
  return value;
}

export async function renderQuestionnaire(container, token) {
  let link;
  try {
    link = await openQuestionnaire(token);
  } catch (err) {
    if (err.status === 410) notice(container, 'quiz.invalid.title', 'quiz.invalid.text');
    else notice(container, 'quiz.title', 'quiz.loadFailed');
    return;
  }
  useLang(link.lang);
  translateShell();
  const lang = getLang();

  const form = element('form', 'feedback-form public-form');
  form.noValidate = true;
  const fields = new Map(); // "parq.heart" -> { question, field }

  for (const [group, titleKey, questions] of [['parq', 'quiz.parq', PARQ], ['lifestyle', 'quiz.lifestyle', LIFESTYLE]]) {
    form.appendChild(element('h2', '', t(titleKey)));
    for (const question of questions) {
      const field = formField(`${group}.${question.id}`, question.label[lang], control(question, lang));
      fields.set(`${group}.${question.id}`, { group, question, field });
      form.appendChild(field.wrap);
    }
  }

  const consentBox = Object.assign(document.createElement('input'), { type: 'checkbox' });
  const consent = formField('consent', t('quiz.consent'), consentBox);
  consent.wrap.classList.add('public-field--check');
  const privacyLink = element('a', 'public-privacy-link', t('register.privacyLink'));
  Object.assign(privacyLink, { href: '/privacy', target: '_blank', rel: 'noopener' });
  consent.wrap.appendChild(privacyLink);

  const formError = element('p', 'field-error');
  formError.setAttribute('role', 'alert');
  const submit = element('button', '', t('quiz.submit'));
  submit.type = 'submit';
  form.append(consent.wrap, formError, submit);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = { token, parq: {}, lifestyle: {}, consent: consentBox.checked };
    let firstInvalid = null;
    for (const { group, question, field } of fields.values()) {
      const value = answer(question, field.control.value.trim());
      const missing = question.required && (value === undefined || value === '');
      field.setError(missing ? t('quiz.required') : '');
      if (missing) firstInvalid ??= field.control;
      else data[group][question.id] = value;
    }
    consent.setError(consentBox.checked ? '' : t('quiz.consentRequired'));
    if (!consentBox.checked) firstInvalid ??= consentBox;
    formError.textContent = firstInvalid ? t('quiz.missing') : '';
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    submit.disabled = true;
    submit.textContent = t('quiz.sending');
    try {
      const result = await submitQuestionnaire(data);
      notice(container, 'quiz.done.title', ...(result.parqFlag ? ['quiz.done.doctor'] : []), 'quiz.done.text');
    } catch (err) {
      if (err.status === 410) return notice(container, 'quiz.invalid.title', 'quiz.invalid.text');
      formError.textContent = t('quiz.failed');
      submit.disabled = false;
      submit.textContent = t('quiz.submit');
    }
  });

  const page = element('div', 'public-page');
  page.append(element('h1', '', t('quiz.title')), element('p', '', t('quiz.intro', { name: link.firstName })), form);
  container.removeAttribute('aria-busy');
  container.replaceChildren(page);
}
