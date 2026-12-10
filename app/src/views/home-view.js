import { submitRegistration } from '../api-client.js';
import { element, formField, select } from '../components/form-field.js';
import { getLang, getLocale, t } from '../lib/i18n.js';
import { PLANS } from '../lib/plans.js';

// Public page for visitors who are not signed in (specs/019): plans, "Sobre mí" and the
// registration form. The menu scrolls instead of changing the hash, which is the router's.

function scrollToSection(section) {
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  section.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  section.querySelector('h2')?.focus({ preventScroll: true });
}

function section(id, titleKey) {
  const el = element('section', 'home-section');
  el.id = id;
  const heading = element('h2', '', t(titleKey));
  heading.tabIndex = -1;
  el.appendChild(heading);
  return el;
}

function planCard(plan, onChoose) {
  const name = plan.name[getLang()];
  const card = element('article', `plan-card${plan.id === 'premium' ? ' plan-card--premium' : ''}`);
  card.appendChild(element('h3', 'plan-name', name));

  const price = element('p', 'plan-price');
  const amount = new Intl.NumberFormat(getLocale() === 'es-MX' ? 'es-ES' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(plan.priceEur);
  price.append(element('strong', '', amount), element('span', '', ` ${t('home.perMonth')}`));
  card.appendChild(price);

  const list = element('ul', 'plan-features');
  for (const feature of plan.features) {
    list.appendChild(element('li', plan.added.includes(feature) ? 'is-added' : '', t(`home.feature.${feature}`)));
  }
  card.appendChild(list);

  const button = element('button', 'home-button', t('home.choose'));
  button.type = 'button';
  button.setAttribute('aria-label', t('home.chooseLabel', { plan: name }));
  button.addEventListener('click', () => onChoose(plan.id));
  card.appendChild(button);
  return card;
}

// Sold per session, so it is not one of the monthly PLANS and has no registration option.
function homeVisitCard() {
  const card = element('article', 'plan-card visit-card');
  card.append(
    element('h3', 'plan-name', t('home.visit.title')),
    element('p', '', t('home.visit.intro')),
    element('p', '', t('home.visit.detail')),
  );
  const list = element('ul', 'plan-features');
  for (const key of ['personal', 'technique', 'tracking']) list.appendChild(element('li', '', t(`home.visit.${key}`)));
  const more = element('a', 'home-button', t('home.visit.more'));
  more.href = `/entrenamiento-domicilio#${getLang()}`;
  card.append(list, element('p', 'visit-price', t('home.visit.price')), more);
  return card;
}

function aboutSection() {
  const about = section('about', 'about.title');
  for (const n of [1, 2, 3, 4, 5]) about.appendChild(element('p', '', t(`about.p${n}`)));
  about.appendChild(element('h3', '', t('about.education')));
  const list = element('ul', 'about-credentials');
  for (const key of ['trainer', 'calisthenics', 'women', 'degree']) {
    const item = element('li', '', t(`about.cert.${key}`));
    if (key !== 'degree') item.appendChild(element('span', '', t(`about.cert.${key}.by`)));
    list.appendChild(item);
  }
  about.appendChild(list);
  return about;
}

function input(type, autocomplete, extra = {}) {
  return Object.assign(document.createElement('input'), { type, autocomplete, ...extra });
}

function registrationForm() {
  const form = element('form', 'feedback-form public-form');
  form.noValidate = true;
  const lang = getLang();

  const fields = {
    planId: formField('planId', t('register.plan'), select(t('register.choosePlan'), PLANS.map((p) => [p.id, `${p.name[lang]} · ${p.priceEur} €`]))),
    name: formField('name', t('register.name'), input('text', 'name', { maxLength: 100 })),
    birthDate: formField('birthDate', t('register.birthDate'), input('date', 'bday')),
    gender: formField(
      'gender',
      t('register.gender'),
      select(t('register.chooseGender'), ['female', 'male', 'other', 'undisclosed'].map((g) => [g, t(`register.gender.${g}`)])),
    ),
    email: formField('email', t('register.email'), input('email', 'email', { maxLength: 254 })),
    phone: formField('phone', t('register.phone'), input('tel', 'tel')),
  };
  form.append(...Object.values(fields).map((f) => f.wrap));

  const privacy = formField('privacyAccepted', t('register.privacy'), input('checkbox', 'off'));
  privacy.wrap.classList.add('public-field--check');
  const privacyLink = element('a', 'public-privacy-link', t('register.privacyLink'));
  Object.assign(privacyLink, { href: '/privacy', target: '_blank', rel: 'noopener' });
  privacy.wrap.appendChild(privacyLink);
  fields.privacyAccepted = privacy;
  form.appendChild(privacy.wrap);

  // Honeypot: hidden from people and assistive technology.
  const trap = element('div', 'public-trap');
  trap.setAttribute('aria-hidden', 'true');
  const website = input('text', 'off', { name: 'website', tabIndex: -1 });
  trap.appendChild(website);
  form.appendChild(trap);

  const formError = element('p', 'field-error');
  formError.setAttribute('role', 'alert');
  const submit = element('button', '', t('register.submit'));
  submit.type = 'submit';
  form.append(formError, submit);

  const showErrors = (errors) => {
    for (const [name, field] of Object.entries(fields)) {
      const code = errors[name];
      field.setError(code ? t(code === 'underage' ? 'register.error.underage' : `register.error.${name}`) : '');
    }
    Object.entries(fields).find(([name]) => errors[name])?.[1].control.focus();
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.textContent = '';
    const value = (name) => fields[name].control.value.trim();
    // The server checks everything again; this only catches the obvious without a round trip.
    const errors = {};
    for (const name of ['planId', 'name', 'birthDate', 'gender', 'email', 'phone']) {
      if (!value(name)) errors[name] = 'invalid';
    }
    if (value('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('email'))) errors.email = 'invalid';
    if (value('phone') && !/^\+\d{8,15}$/.test(value('phone').replace(/[\s().-]/g, ''))) errors.phone = 'invalid';
    if (!privacy.control.checked) errors.privacyAccepted = 'invalid';
    showErrors(errors);
    if (Object.keys(errors).length) return;

    submit.disabled = true;
    submit.textContent = t('register.sending');
    try {
      const result = await submitRegistration({
        planId: value('planId'),
        name: value('name'),
        birthDate: value('birthDate'),
        gender: value('gender'),
        email: value('email'),
        phone: value('phone'),
        privacyAccepted: true,
        website: website.value,
        lang,
      });
      const done = element('div', 'public-done');
      done.setAttribute('role', 'status');
      done.tabIndex = -1;
      done.append(element('h3', '', t('register.done.title')), element('p', '', t(result.emailSent ? 'register.done.sent' : 'register.done.notSent')));
      form.replaceWith(done);
      done.focus();
    } catch (err) {
      if (err.fields) showErrors(err.fields);
      else formError.textContent = t('register.failed');
      submit.disabled = false;
      submit.textContent = t('register.submit');
    }
  });

  return { form, plan: fields.planId.control };
}

export function renderHome(container) {
  container.removeAttribute('aria-busy');
  container.innerHTML = '';
  const page = element('div', 'home');

  const register = section('register', 'register.title');
  register.appendChild(element('p', '', t('register.intro')));
  const { form, plan } = registrationForm();
  register.appendChild(form);

  const plans = section('plans', 'home.plans');
  const grid = element('div', 'plan-grid');
  for (const item of PLANS) {
    grid.appendChild(
      planCard(item, (id) => {
        plan.value = id;
        scrollToSection(register);
      }),
    );
  }
  plans.append(grid, homeVisitCard());

  const about = aboutSection();

  const menu = element('nav', 'home-menu');
  menu.setAttribute('aria-label', t('home.menuLabel'));
  for (const [key, target] of [['plans', plans], ['about', about], ['register', register]]) {
    const button = element('button', '', t(`home.menu.${key}`));
    button.type = 'button';
    button.addEventListener('click', () => scrollToSection(target));
    menu.appendChild(button);
  }

  const hero = element('header', 'home-hero');
  hero.append(element('h1', '', t('home.title')), element('p', '', t('home.intro')));

  page.append(menu, hero, plans, about, register);
  container.appendChild(page);
}
