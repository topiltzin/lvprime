import {
  addRegistrationClient,
  deleteRegistration,
  getRegistration,
  getRegistrations,
  markRegistrationPaid,
  resendRegistration,
} from '../api-client.js';
import { element } from '../components/form-field.js';
import { formatDate } from '../lib/format.js';
import { getLang, t } from '../lib/i18n.js';
import { getPlan } from '../lib/plans.js';
import { LIFESTYLE, PARQ } from '../lib/questionnaire.js';

// The coach's plan registrations (specs/019): #/registrations and #/registrations/<id>.

function badges(item) {
  const wrap = element('span', 'reg-badges');
  wrap.appendChild(element('span', `reg-badge reg-badge--${item.status}`, t(`reg.status.${item.status}`)));
  if (item.emailFailed) wrap.appendChild(element('span', 'reg-badge reg-badge--warning', t('reg.emailFailed')));
  if (item.parqFlag) wrap.appendChild(element('span', 'reg-badge reg-badge--warning', t('reg.parqFlag')));
  return wrap;
}

const planLine = (item) => `${getPlan(item.planId)?.name[getLang()] ?? item.planId} · ${item.priceEur} € · ${item.concept}`;

async function renderList(container) {
  const { registrations } = await getRegistrations();
  const page = element('div', 'reg-page');
  page.appendChild(element('h1', '', t('reg.title')));
  if (!registrations.length) page.appendChild(element('p', '', t('reg.empty')));
  const list = element('ul', 'reg-list');
  for (const item of registrations) {
    const link = element('a', 'reg-row');
    link.href = `#/registrations/${item.id}`;
    link.append(element('strong', '', item.name), element('span', 'reg-meta', planLine(item)), badges(item));
    const li = element('li');
    li.appendChild(link);
    list.appendChild(li);
  }
  page.appendChild(list);
  container.replaceChildren(page);
}

function answers(titleKey, questions, values) {
  const wrap = element('section', 'reg-answers');
  wrap.appendChild(element('h2', '', t(titleKey)));
  const list = element('dl');
  const lang = getLang();
  for (const question of questions) {
    const value = values[question.id];
    let shown = value;
    if (question.type === 'yesno') shown = t(value ? 'quiz.yes' : 'quiz.no');
    if (question.type === 'choice') shown = question.options.find((o) => o.value === value)?.label[lang] ?? value;
    const term = element('dt', '', question.label[lang]);
    const detail = element('dd', question.type === 'yesno' && value ? 'is-flagged' : '', String(shown ?? '') || '—');
    list.append(term, detail);
  }
  wrap.appendChild(list);
  return wrap;
}

function renderDetail(container, item, message = '') {
  const page = element('div', 'reg-page');
  const back = element('a', '', `← ${t('reg.back')}`);
  back.href = '#/registrations';
  page.append(back, element('h1', '', item.name), element('p', 'reg-meta', planLine(item)), badges(item));

  const contact = element('dl', 'reg-contact');
  const row = (label, value) => contact.append(element('dt', '', label), element('dd', '', value));
  row(t('register.email'), item.email);
  row(t('register.phone'), item.phone);
  row(t('register.birthDate'), formatDate(item.birthDate));
  row(t('register.gender'), t(`register.gender.${item.gender}`));
  row(t('reg.registered'), formatDate(item.createdAt.slice(0, 10)));
  page.appendChild(contact);

  const status = element('p', 'reg-message', message);
  status.setAttribute('role', 'status');
  const actions = element('div', 'reg-actions');

  const action = (key, run, className = 'home-button home-button--quiet') => {
    const button = element('button', className, t(key));
    button.type = 'button';
    button.addEventListener('click', async () => {
      for (const b of actions.querySelectorAll('button')) b.disabled = true;
      try {
        const result = await run();
        const note = result.emailSent === undefined ? '' : t(result.emailSent ? 'reg.sent' : 'reg.notSent');
        renderDetail(container, result.registration, note);
      } catch (err) {
        const known = ['email_taken', 'customer_exists', 'already_active'].includes(err.body?.error);
        status.textContent = t(known ? `reg.error.${err.body.error}` : 'reg.actionFailed');
        for (const b of actions.querySelectorAll('button')) b.disabled = false;
      }
    });
    actions.appendChild(button);
    return button;
  };

  if (item.status === 'pending') action('reg.markPaid', () => markRegistrationPaid(item.id), 'home-button');
  if (item.status !== 'pending' && !item.clientSlug) action('reg.addClient', () => addRegistrationClient(item.id), 'home-button');
  if (item.status === 'pending') action('reg.resend', () => resendRegistration(item.id));
  if (item.clientSlug) {
    action('reg.resendInvite', () => resendRegistration(item.id));
    const client = element('a', 'home-button', t('reg.viewClient'));
    client.href = `#/customers/${encodeURIComponent(item.clientSlug)}`;
    actions.appendChild(client);
  }
  const whatsapp = element('a', 'home-button home-button--quiet', t('reg.whatsapp'));
  Object.assign(whatsapp, { href: item.whatsappUrl, target: '_blank', rel: 'noopener noreferrer' });
  actions.appendChild(whatsapp);

  // Two steps inside the page instead of a browser confirm().
  const remove = element('button', 'home-button home-button--danger', t('reg.delete'));
  remove.type = 'button';
  const confirm = element('button', 'home-button home-button--danger', t('reg.deleteConfirm'));
  confirm.type = 'button';
  confirm.hidden = true;
  const cancel = element('button', 'home-button home-button--quiet', t('common.cancel'));
  cancel.type = 'button';
  cancel.hidden = true;
  const ask = (asking) => {
    remove.hidden = asking;
    confirm.hidden = cancel.hidden = !asking;
  };
  remove.addEventListener('click', () => ask(true));
  cancel.addEventListener('click', () => ask(false));
  confirm.addEventListener('click', async () => {
    confirm.disabled = true;
    try {
      await deleteRegistration(item.id);
      window.location.hash = '#/registrations';
    } catch {
      status.textContent = t('reg.actionFailed');
      confirm.disabled = false;
    }
  });
  actions.append(remove, confirm, cancel);
  page.append(actions, status);

  if (item.parq) page.appendChild(answers('quiz.parq', PARQ, item.parq));
  if (item.lifestyle) page.appendChild(answers('quiz.lifestyle', LIFESTYLE, item.lifestyle));
  container.replaceChildren(page);
}

export async function renderRegistrations(container, id = null) {
  container.removeAttribute('aria-busy');
  try {
    if (id) renderDetail(container, (await getRegistration(id)).registration);
    else await renderList(container);
  } catch {
    container.replaceChildren(element('p', 'field-error', t('reg.loadFailed')));
  }
}
