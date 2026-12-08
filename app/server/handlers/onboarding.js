import { readJsonBodyOr422, sendJson } from '../http.js';
import { sendEmail } from '../lib/email.js';
import * as store from '../lib/onboarding.js';
import { findLatestForClient } from '../lib/registrations.js';
import { onboardingDoneNotice } from '../lib/registration-emails.js';
import { hasParqYes, ONBOARDING_VERSION, validateOnboarding } from '../../src/lib/onboarding.js';

// New-client onboarding form (specs/020 plan.md). The client sends it once; only the coach
// can read it back.

const appUrl = () => (process.env.APP_URL || 'http://localhost:5173').replace(/\/+$/, '');
const MAX_NOTES = 5000;

function ageFrom(birthDate) {
  const today = new Date().toISOString().slice(0, 10);
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

// Age and gender from the client's registration, so they are not asked twice.
async function knownFromRegistration(slug, email) {
  try {
    const row = await findLatestForClient(slug, email?.toLowerCase() ?? null);
    if (!row) return {};
    return { age: ageFrom(row.birth_date), gender: row.gender };
  } catch (err) {
    console.error('Registration lookup failed:', err.message);
    return {};
  }
}

const clientOnly = (req, res) => {
  if (req.actor?.role === 'customer') return true;
  sendJson(res, 403, { error: 'forbidden' });
  return false;
};

export async function handleGetOwnOnboarding(req, res) {
  if (!clientOnly(req, res)) return;
  const { slug, email, customer } = req.actor;
  const known = await knownFromRegistration(slug, email);
  sendJson(res, 200, {
    required: await store.isOnboardingPending(slug),
    name: customer.name || '',
    known,
  });
}

export async function handleSubmitOnboarding(req, res) {
  if (!clientOnly(req, res)) return;
  const body = await readJsonBodyOr422(req, res);
  if (body === undefined) return;
  const { slug, email, customer } = req.actor;

  const row = await store.getOnboarding(slug);
  if (!row || row.completed_at) return sendJson(res, 409, { error: 'already_completed' });

  const known = await knownFromRegistration(slug, email);
  const { answers, fields } = validateOnboarding(body?.answers, known);
  if (body?.consent !== true) fields.consent = 'invalid';
  if (Object.keys(fields).length) return sendJson(res, 422, { error: 'validation_failed', fields });

  const parqFlag = hasParqYes(answers);
  const now = new Date().toISOString();
  const saved = await store.completeOnboarding(slug, {
    answers: { ...known, ...answers },
    parq_flag: parqFlag,
    version: ONBOARDING_VERSION,
    lang: body.lang === 'en' ? 'en' : 'es',
    consent_at: now,
    completed_at: now,
  });
  if (!saved) return sendJson(res, 409, { error: 'already_completed' });

  // The answers are already saved: a failed notice must not make the client send again.
  if (process.env.COACH_EMAIL) {
    try {
      const url = `${appUrl()}/#/customers/${encodeURIComponent(slug)}`;
      await sendEmail({ to: process.env.COACH_EMAIL, ...onboardingDoneNotice(customer.name || slug, parqFlag, url) });
    } catch (err) {
      console.error('Onboarding notice failed:', err.message);
    }
  } else {
    console.error('Onboarding notice not sent: set COACH_EMAIL.');
  }
  sendJson(res, 200, { ok: true, parqFlag });
}

// ---- Coach ----

function view(row) {
  if (!row) return { status: 'none' };
  return {
    status: row.completed_at ? 'completed' : 'pending',
    completedAt: row.completed_at ?? null,
    answers: row.answers ?? null,
    parqFlag: !!row.parq_flag,
    coachNotes: row.coach_notes ?? '',
  };
}

export async function handleGetOnboarding(req, res, slug) {
  sendJson(res, 200, view(await store.getOnboarding(slug)));
}

export async function handlePutOnboardingNotes(req, res, slug) {
  const body = await readJsonBodyOr422(req, res);
  if (body === undefined) return;
  const notes = typeof body?.notes === 'string' ? body.notes.trim() : null;
  if (notes === null || notes.length > MAX_NOTES) return sendJson(res, 422, { error: 'validation_failed', fields: { notes: 'invalid' } });
  const row = await store.saveCoachNotes(slug, notes);
  if (!row) return sendJson(res, 404, { error: 'not_found' });
  sendJson(res, 200, view(row));
}

export async function handleDeleteOnboarding(req, res, slug) {
  await store.removeOnboarding(slug);
  sendJson(res, 200, { status: 'none' });
}
