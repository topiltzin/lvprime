import { renderOverview } from './views/overview-view.js';
import { renderCustomer } from './views/customer-view.js';
import { renderLogin } from './views/login-view.js';
import { renderChangePassword } from './views/change-password-view.js';
import { renderResetPassword } from './views/reset-password-view.js';
import { renderHome } from './views/home-view.js';
import { renderQuestionnaire } from './views/questionnaire-view.js';
import { renderRegistrations } from './views/registrations-view.js';
import { getSession, getWelcomeDue, logout, markWelcomeSeen, setPasswordRequiredHandler, setUnauthorizedHandler } from './api-client.js';
import { t } from './lib/i18n.js';
import { renderSidebar } from './components/sidebar.js';
import { renderHeaderAccount } from './components/header-account.js';
import { mountChatPanel } from './components/chat-panel.js';
import { openWelcomePopup } from './components/welcome-popup.js';
import { renderLangSwitch, translateShell } from './components/lang-switch.js';

const app = document.getElementById('app');
const sidebar = document.getElementById('sidebar');

// Before the first view, so nothing renders in the wrong language (src/lib/i18n.js).
translateShell();
renderLangSwitch(document.getElementById('header-lang'));

// Who is signed in: { role: 'coach' | 'customer', slug, mustChangePassword } or null.
// A customer only ever sees their own page, so their route is fixed to it.
let session = null;
// True for visitors who are not signed in, on the public page or its sign-in screen.
let publicMode = false;
const isPublicHash = () => ['', '#/', '#/login'].includes(window.location.hash);
const isCustomer = () => session?.role === 'customer';

function currentRoute() {
  if (isCustomer()) return { name: 'customer', slug: session.slug };
  const hash = window.location.hash.replace(/^#/, '') || '/';
  const registrationMatch = hash.match(/^\/registrations(?:\/(\d+))?\/?$/);
  if (registrationMatch) return { name: 'registrations', id: registrationMatch[1] || null };
  const customerMatch = hash.match(/^\/customers\/([^/]+)\/?$/);
  if (customerMatch) return { name: 'customer', slug: decodeURIComponent(customerMatch[1]) };
  return { name: 'overview' };
}

// Visitors: the plans page at the root, sign-in at #/login.
async function renderPublic() {
  sidebar.hidden = true;
  if (window.location.hash === '#/login') {
    await renderLogin(app);
    window.location.hash = '#/';
    window.location.reload();
    return;
  }
  renderHome(app);
  window.scrollTo(0, 0);
}

async function render() {
  if (publicMode) {
    // Any other address needs an account: reload so the usual sign-in gate handles it.
    if (isPublicHash()) await renderPublic();
    else window.location.reload();
    return;
  }
  // "#/login" while signed in is just the start page.
  const route = currentRoute();
  if (route.name === 'customer') {
    await renderCustomer(app, route.slug, { role: session?.role || 'coach' });
  } else if (route.name === 'registrations') {
    await renderRegistrations(app, route.id);
  } else {
    await renderOverview(app);
  }
  // After the view, so an expired session shows one login screen, not two requests racing.
  if (isCustomer()) {
    sidebar.hidden = true;
  } else {
    await renderSidebar(sidebar, route.name === 'customer' ? route.slug : null);
  }
  document.body.classList.toggle('has-sidebar', !sidebar.hidden);
}

// The login screen replaces whatever view was mid-render, so after sign-in reload
// (same hash) instead of resuming the interrupted request into a detached DOM.
setUnauthorizedHandler(async () => {
  await renderLogin(app);
  window.location.reload();
  await new Promise(() => {});
});

// A customer on the coach's default password must replace it before anything else.
setPasswordRequiredHandler(async () => {
  await renderChangePassword(app);
  window.location.reload();
  await new Promise(() => {});
});

window.addEventListener('hashchange', render);

async function start() {
  // The emailed link (#/reset-password?token=…) works signed out and replaces the app.
  const resetMatch = window.location.hash.match(/^#\/reset-password\?token=(.+)$/);
  if (resetMatch) {
    await renderResetPassword(app, decodeURIComponent(resetMatch[1]));
    window.location.hash = '#/';
    window.location.reload();
    return;
  }

  // The personal questionnaire link works with or without a session and replaces the app.
  const quizMatch = window.location.hash.match(/^#\/cuestionario\/([^/?]+)$/);
  if (quizMatch) {
    document.getElementById('header-account').replaceChildren();
    document.getElementById('header-lang').replaceChildren();
    window.addEventListener('hashchange', () => window.location.reload());
    window.removeEventListener('hashchange', render);
    await renderQuestionnaire(app, quizMatch[1]);
    return;
  }

  try {
    session = await getSession();
  } catch {
    session = null; // unreachable server: the first view reports it
  }

  if (session?.disabled) {
    // An archived customer: end the session and say why.
    await logout().catch(() => {});
    await renderLogin(app, { notice: t('login.accountDisabled') });
    window.location.reload();
    return;
  }
  if (session?.mustChangePassword) {
    await renderChangePassword(app);
    window.location.reload();
    return;
  }
  if (!session?.authenticated) session = null;

  if (!session && isPublicHash()) {
    publicMode = true;
    const signIn = document.createElement('a');
    signIn.className = 'header-link';
    signIn.href = '#/login';
    signIn.textContent = t('public.login');
    document.getElementById('header-account').replaceChildren(signIn);
    await renderPublic();
    return;
  }

  // Once per page load, after the first view has passed the sign-in gate.
  await render();
  renderHeaderAccount(document.getElementById('header-account'), session);
  // The assistant is for the coach and customers alike (each has their own memory).
  // Signed in by now (the login screen reloads the page), so never on the sign-in page.
  mountChatPanel(document.body);
  if (isCustomer()) showWelcomeIfDue();
}

const pad2 = (n) => String(n).padStart(2, '0');

// A customer's motivational welcome from the coach (specs/018): after the page is up, ask
// whether one is due for the customer's local date and show it once. Never blocks or breaks
// sign-in, so every failure is swallowed.
async function showWelcomeIfDue() {
  try {
    const now = new Date();
    const today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const due = await getWelcomeDue(session.slug, today);
    if (!due?.due) return;
    const name = (session.name || '').trim().split(/\s+/)[0];
    await openWelcomePopup({ name, body: due.message.body, coachName: due.message.coachName });
    await markWelcomeSeen(session.slug, due.weekStart);
  } catch {
    // The popup is a bonus; nothing to tell the customer if it can't be shown.
  }
}

start();
