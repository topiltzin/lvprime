import { readJsonBodyOr422, sendJson } from '../http.js';
import { sendEmail } from '../lib/email.js';
import * as store from '../lib/registrations.js';
import { concept, newRegistrationNotice, paymentEmail, questionnaireDoneNotice, questionnaireEmail } from '../lib/registration-emails.js';
import { getPlan } from '../../src/lib/plans.js';
import { QUESTIONNAIRE_VERSION, validateAnswers } from '../../src/lib/questionnaire.js';

// Plan registrations (specs/019 contracts/api.md). Public: register, open and send the
// questionnaire. Everything else is coach-only (server/index.js).
// Field errors are codes ('invalid', 'underage'); the page words them in its language.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GENDERS = ['female', 'male', 'other', 'undisclosed'];
const MAX_NEW_PER_HOUR = 20;
const SAME_PLAN_COOLDOWN_MS = 10 * 60_000;
const CHANGED_PLAN_COOLDOWN_MS = 60_000;
const LINK_DAYS = 14;

const nowIso = () => new Date().toISOString();
const appUrl = () => (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
const registrationsUrl = () => `${appUrl()}/#/registrations`;
const questionnaireUrl = (row) => `${appUrl()}/#/cuestionario/${store.createLinkToken(row)}`;
const linkExpiry = () => new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString();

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

async function sendQuestionnaireLink(row) {
  const sent = await trySend(row.email, questionnaireEmail(row, questionnaireUrl(row)));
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
    if (!row || recent) return sendJson(res, 200, { ok: true, emailSent: false });
    return sendJson(res, 200, { ok: true, emailSent: await sendPaymentDetails(row) });
  }

  if (!row) return sendJson(res, 200, { ok: true, emailSent: false });
  const emailSent = await sendPaymentDetails(row);
  await trySend(process.env.COACH_EMAIL, newRegistrationNotice(row, registrationsUrl()));
  sendJson(res, 200, { ok: true, emailSent });
}

// ---- Questionnaire (public, by personal link) ----

const linkInvalid = (res) => sendJson(res, 410, { error: 'link_invalid' });

export async function handleOpenQuestionnaire(req, res) {
  const body = await readJsonBodyOr422(req, res);
  if (body === undefined) return;
  const row = await store.readLinkToken(body?.token);
  if (!row) return linkInvalid(res);
  sendJson(res, 200, { firstName: row.name.trim().split(/\s+/)[0], lang: row.lang, version: QUESTIONNAIRE_VERSION });
}

export async function handleSubmitQuestionnaire(req, res) {
  const body = await readJsonBodyOr422(req, res);
  if (body === undefined) return;
  const row = await store.readLinkToken(body?.token);
  if (!row) return linkInvalid(res);

  const { parq, lifestyle, fields } = validateAnswers(body.parq, body.lifestyle);
  if (body.consent !== true) fields.consent = 'invalid';
  if (Object.keys(fields).length) return invalid(res, fields);

  const parqFlag = Object.values(parq).includes(true);
  const saved = await store.updateRegistration(
    row.id,
    {
      parq,
      lifestyle,
      questionnaire_version: QUESTIONNAIRE_VERSION,
      parq_flag: parqFlag,
      health_consent_at: nowIso(),
      completed_at: nowIso(),
      link_expires_at: null,
      status: 'completed',
    },
    { expectedStatus: 'paid' },
  );
  if (!saved) return linkInvalid(res);
  await trySend(process.env.COACH_EMAIL, questionnaireDoneNotice(saved, registrationsUrl()));
  sendJson(res, 200, { ok: true, parqFlag });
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
    linkActive: store.hasActiveLink(row),
    emailFailed: (row.status === 'pending' && !row.payment_email_at) || (row.status === 'paid' && !row.link_email_at),
    parqFlag: !!row.parq_flag,
  };
}

// A wa.me link with the message already written; the coach presses send.
function whatsappUrl(row) {
  const config = paymentConfig();
  let text = row.lang === 'es' ? `Hola ${row.name},` : `Hi ${row.name},`;
  if (row.status === 'pending' && config) text = paymentEmail(row, config).text;
  else if (store.hasActiveLink(row)) text = questionnaireEmail(row, questionnaireUrl(row)).text;
  return `https://wa.me/${row.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
}

const detail = (row) => ({
  ...summary(row),
  parq: row.parq ?? null,
  lifestyle: row.lifestyle ?? null,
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
  const row = await store.updateRegistration(
    id,
    { status: 'paid', paid_at: nowIso(), link_expires_at: linkExpiry(), link_email_at: null },
    { expectedStatus: 'pending' },
  );
  // Not pending any more (double tap): nothing to send.
  if (!row) return replyWithDetail(res, id);
  const emailSent = await sendQuestionnaireLink(row);
  await replyWithDetail(res, id, { emailSent });
}

export async function handleResend(req, res, id) {
  let row = await store.getRegistration(id);
  if (!row) return notFound(res);
  if (row.status === 'completed') return sendJson(res, 409, { error: 'already_completed' });
  if (row.status === 'pending') return replyWithDetail(res, id, { emailSent: await sendPaymentDetails(row) });
  row = await store.updateRegistration(id, { link_expires_at: linkExpiry(), link_email_at: null }, { expectedStatus: 'paid' });
  if (!row) return replyWithDetail(res, id);
  await replyWithDetail(res, id, { emailSent: await sendQuestionnaireLink(row) });
}

export async function handleRevokeLink(req, res, id) {
  const row = await store.getRegistration(id);
  if (!row) return notFound(res);
  await store.updateRegistration(id, { link_version: row.link_version + 1, link_expires_at: null }, { expectedStatus: 'paid' });
  await replyWithDetail(res, id);
}

export async function handleDeleteRegistration(req, res, id) {
  if (!(await store.removeRegistration(id))) return notFound(res);
  sendJson(res, 200, { ok: true });
}
