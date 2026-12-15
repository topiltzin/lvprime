import crypto from 'node:crypto';
import { createAuthUser, deleteAuthUser, getAuthUserEmail, setAuthPassword } from '../auth.js';
import { readJsonBodyOr422, sendJson } from '../http.js';
import { createCustomer, CustomerExistsError, CustomerNotFoundError, getCustomerAccess, linkCustomerAccount, setMustChangePassword } from '../lib/customer-data.js';
import { sendEmail } from '../lib/email.js';
import { startOnboarding } from '../lib/onboarding.js';
import * as store from '../lib/registrations.js';
import { slugifyName } from '../measurements.js';
import { concept, invitationEmail, newRegistrationNotice, paymentEmail } from '../lib/registration-emails.js';
import { getPlan } from '../../src/lib/plans.js';

// Plan registrations (specs/019 contracts/api.md, specs/020). Public: register. Everything
// else is coach-only (server/index.js).
// Field errors are codes ('invalid', 'underage'); the page words them in its language.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENDERS = ['female', 'male', 'other', 'undisclosed'];
const MAX_NEW_PER_HOUR = 20;
const SAME_PLAN_COOLDOWN_MS = 10 * 60_000;
const CHANGED_PLAN_COOLDOWN_MS = 60_000;
// No look-alike characters (0/O, 1/l/I): the client types this by hand.
const PASSWORD_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

const nowIso = () => new Date().toISOString();
const appUrl = () => (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
const registrationsUrl = () => `${appUrl()}/#/registrations`;

function paymentConfig() {
  const config = {
    holder: process.env.PAYMENT_ACCOUNT_HOLDER,
    iban: process.env.PAYMENT_IBAN,
    email: process.env.COACH_EMAIL,
    whatsapp: process.env.COACH_WHATSAPP,
  };
  return Object.values(config).every(Boolean) ? config : null;
}

// False instead of throwing: a registration is kept even when its email can't go out.
async function trySend(to, content) {
  if (!to) return false;
  try {
    await sendEmail({ to, ...content });
    return true;
  } catch (err) {
    console.error('Registration email failed:', err.message);
    return false;
  }
}

async function sendPaymentDetails(row) {
  const config = paymentConfig();
  if (!config) {
    console.error('Registration email not sent: set PAYMENT_ACCOUNT_HOLDER, PAYMENT_IBAN, COACH_EMAIL and COACH_WHATSAPP.');
    return false;
  }
  const sent = await trySend(row.email, paymentEmail(row, config));
  if (sent) await store.updateRegistration(row.id, { payment_email_at: nowIso() });
  return sent;
}

// Random per client and replaced at first sign-in (must_change_password). Never stored or logged.
function provisionalPassword() {
  const random = Array.from({ length: 10 }, () => PASSWORD_CHARS[crypto.randomInt(PASSWORD_CHARS.length)]);
  return `Lv${random.join('')}${crypto.randomInt(2, 10)}`;
}

// link_email_at records when the access email last went out.
async function sendInvitation(row, password) {
  const sent = await trySend(row.email, invitationEmail(row, password, `${appUrl()}/#/login`));
  if (sent) await store.updateRegistration(row.id, { link_email_at: nowIso() });
  return sent;
}

function isAdult(birthDate) {
  const today = new Date();
  const limit = new Date(Date.UTC(today.getUTCFullYear() - 18, today.getUTCMonth(), today.getUTCDate()));
  return birthDate <= limit.toISOString().slice(0, 10);
}

const isRealDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '1900-01-01' && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

const str = (v) => (typeof v === 'string' ? v.trim() : '');

function readRegistration(body) {
  const data = {
    name: str(body.name),
    birth_date: str(body.birthDate),
    gender: str(body.gender),
    email: str(body.email).toLowerCase(),
    phone: str(body.phone).replace(/[\s().-]/g, ''),
    plan_id: str(body.planId),
    lang: body.lang === 'en' ? 'en' : 'es',
  };
  const fields = {};
  if (data.name.length < 2 || data.name.length > 100 || /[\r\n\t]/.test(data.name)) fields.name = 'invalid';
  if (!isRealDate(data.birth_date)) fields.birthDate = 'invalid';
  else if (!isAdult(data.birth_date)) fields.birthDate = 'underage';
  if (!GENDERS.includes(data.gender)) fields.gender = 'invalid';
  if (data.email.length > 254 || !EMAIL_PATTERN.test(data.email)) fields.email = 'invalid';
  if (!/^\+\d{8,15}$/.test(data.phone)) fields.phone = 'invalid';
  if (!getPlan(data.plan_id)) fields.planId = 'invalid';
  if (body.privacyAccepted !== true) fields.privacyAccepted = 'invalid';
  return { data, fields };
}

const invalid = (res, fields) => sendJson(res, 422, { error: 'validation_failed', fields });

export async function handleRegister(req, res) {
  const body = await readJsonBodyOr422(req, res);
  if (body === undefined) return;
  // Honeypot: people never see this field, so only a script fills it.
  if (str(body?.website)) return sendJson(res, 200, { ok: true, emailSent: true });

  const { data, fields } = readRegistration(body || {});
  if (Object.keys(fields).length) return invalid(res, fields);
  data.price_eur = getPlan(data.plan_id).priceEur;

  // A repeat registration only changes the plan and language, so nobody can swap another
  // person's phone or name; the reply is the same either way (research R7).
  let existing = await store.findPendingByEmail(data.email);
  const isRepeat = !!existing; // false for a double tap: the first request sends the notice
  let row;
  if (!existing) {
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    if ((await store.countCreatedSince(hourAgo)) >= MAX_NEW_PER_HOUR) {
      return sendJson(res, 429, { error: 'rate_limited' });
    }
    row = await store.insertRegistration({ ...data, privacy_accepted_at: nowIso() });
    if (!row) existing = await store.findPendingByEmail(data.email); // double tap
  }

  if (existing) {
    const changed = existing.plan_id !== data.plan_id || existing.lang !== data.lang;
    const cooldown = changed ? CHANGED_PLAN_COOLDOWN_MS : SAME_PLAN_COOLDOWN_MS;
    const recent = !!existing.payment_email_at && Date.now() - Date.parse(existing.payment_email_at) < cooldown;
    if (recent && !changed) return sendJson(res, 200, { ok: true, emailSent: true });
    const patch = { plan_id: data.plan_id, price_eur: data.price_eur, lang: data.lang };
    // The old email no longer matches the plan: flag it until the new one goes out.
    if (changed) patch.payment_email_at = null;
    row = await store.updateRegistration(existing.id, patch, { expectedStatus: 'pending' });
    if (!row) return sendJson(res, 200, { ok: true, emailSent: false });
    if (isRepeat) await trySend(process.env.COACH_EMAIL, newRegistrationNotice(row, registrationsUrl(), { repeat: true }));
    if (recent) return sendJson(res, 200, { ok: true, emailSent: false });
    return sendJson(res, 200, { ok: true, emailSent: await sendPaymentDetails(row) });
  }

  if (!row) return sendJson(res, 200, { ok: true, emailSent: false });
  const emailSent = await sendPaymentDetails(row);
  await trySend(process.env.COACH_EMAIL, newRegistrationNotice(row, registrationsUrl()));
  sendJson(res, 200, { ok: true, emailSent });
}

// ---- Coach ----

function summary(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    birthDate: row.birth_date,
    gender: row.gender,
    planId: row.plan_id,
    priceEur: row.price_eur,
    lang: row.lang,
    status: row.status,
    concept: concept(row.id),
    createdAt: row.created_at,
    paidAt: row.paid_at ?? null,
    completedAt: row.completed_at ?? null,
    emailFailed: row.status === 'pending' && !row.payment_email_at,
    parqFlag: !!row.parq_flag,
  };
}

// A wa.me link with the message already written; the coach presses send.
function whatsappUrl(row) {
  const config = paymentConfig();
  let text = row.lang === 'es' ? `Hola ${row.name},` : `Hi ${row.name},`;
  if (row.status === 'pending' && config) text = paymentEmail(row, config).text;
  return `https://wa.me/${row.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

const detail = (row) => ({
  ...summary(row),
  parq: row.parq ?? null,
  lifestyle: row.lifestyle ?? null,
  clientSlug: row.client_slug ?? null,
  whatsappUrl: whatsappUrl(row),
});

const notFound = (res) => sendJson(res, 404, { error: 'not_found' });

// Re-reads the row so the reply shows what the action left behind.
async function replyWithDetail(res, id, extra = {}) {
  const row = await store.getRegistration(id);
  if (!row) return notFound(res);
  sendJson(res, 200, { registration: detail(row), ...extra });
}

export async function handleListRegistrations(req, res) {
  sendJson(res, 200, { registrations: (await store.listRegistrations()).map(summary) });
}

export function handleGetRegistration(req, res, id) {
  return replyWithDetail(res, id);
}

export async function handleMarkPaid(req, res, id) {
  await store.updateRegistration(id, { status: 'paid', paid_at: nowIso(), link_email_at: null }, { expectedStatus: 'pending' });
  await replyWithDetail(res, id);
}

// POST /api/registrations/<id>/client: creates the client and their sign-in from a paid
// registration, asks them for the onboarding form and emails the invitation.
export async function handleAddClient(req, res, id) {
  const row = await store.getRegistration(id);
  if (!row) return notFound(res);
  if (row.status === 'pending') return sendJson(res, 409, { error: 'not_paid' });
  if (row.client_slug) return sendJson(res, 409, { error: 'already_added', slug: row.client_slug });
  const slug = slugifyName(row.name);
  if (!slug) return sendJson(res, 422, { error: 'validation_failed', fields: { name: 'invalid' } });

  const password = provisionalPassword();
  const created = await createAuthUser(row.email, password);
  if (created.error === 'email_taken') return sendJson(res, 409, { error: 'email_taken' });
  if (created.error) {
    console.error('Create account error:', created.error);
    return sendJson(res, 502, { error: 'auth_unavailable' });
  }

  try {
    await createCustomer(slug, row.name);
    await linkCustomerAccount(slug, created.user.id);
  } catch (err) {
    // Don't leave a sign-in that belongs to no customer.
    await deleteAuthUser(created.user.id).catch((e) => console.error('Cleanup failed:', e));
    // A client with that name exists: the coach gives access from their page instead.
    if (err instanceof CustomerExistsError) return sendJson(res, 409, { error: 'customer_exists', slug });
    throw err;
  }
  await startOnboarding(slug);
  await store.updateRegistration(row.id, { client_slug: slug });
  await replyWithDetail(res, id, { emailSent: await sendInvitation(row, password) });
}

// Sends the payment details again, or, once the client has been added, a new provisional
// password. Never after they set their own: that would undo it.
export async function handleResend(req, res, id) {
  const row = await store.getRegistration(id);
  if (!row) return notFound(res);
  if (row.status === 'pending') return replyWithDetail(res, id, { emailSent: await sendPaymentDetails(row) });
  if (!row.client_slug) return sendJson(res, 409, { error: 'not_added' });
  // The client's current sign-in, which the coach may have corrected since (specs/021).
  const access = await getCustomerAccess(row.client_slug).catch((err) => {
    if (err instanceof CustomerNotFoundError) return null;
    throw err;
  });
  if (!access?.hasAccess) return sendJson(res, 409, { error: 'not_added' });
  if (!access.mustChangePassword) return sendJson(res, 409, { error: 'already_active' });
  const { email } = await getAuthUserEmail(access.authUserId);
  if (!email) return sendJson(res, 409, { error: 'not_added' });
  const password = provisionalPassword();
  const updated = await setAuthPassword(access.authUserId, password);
  if (updated.error) {
    console.error('Reset password error:', updated.error);
    return sendJson(res, 502, { error: 'auth_unavailable' });
  }
  await setMustChangePassword(row.client_slug, true);
  await replyWithDetail(res, id, { emailSent: await sendInvitation({ ...row, email }, password) });
}

export async function handleDeleteRegistration(req, res, id) {
  if (!(await store.removeRegistration(id))) return notFound(res);
  sendJson(res, 200, { ok: true });
}
