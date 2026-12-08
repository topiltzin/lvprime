import crypto from 'node:crypto';
import { signQuestionnaireLink } from '../auth.js';
import { getSupabaseClient } from './database-client.js';
import { DatabaseError } from './customer-data.js';

// Access to the `registrations` table (specs/019 data-model.md) and the questionnaire link.
// Names, contact details and health answers are never logged.

// Everything the coach's list needs: no health answers.
const LIST_COLUMNS =
  'id, name, birth_date, gender, email, phone, plan_id, price_eur, lang, status, created_at, payment_email_at, paid_at, link_version, link_expires_at, link_email_at, parq_flag, completed_at';

const UNIQUE_VIOLATION = '23505';

// Test-only: replaces the queries below with an in-memory store; pass null to restore.
let override = null;
export function setRegistrationsForTests(impl) {
  override = impl || null;
}

const db = () => getSupabaseClient().from('registrations');

function check({ data, error }, context) {
  if (error) throw new DatabaseError(`${context}: ${error.message}`, error);
  return data;
}

export async function findPendingByEmail(email) {
  if (override) return override.findPendingByEmail(email);
  return check(await db().select('*').eq('email', email).eq('status', 'pending').maybeSingle(), 'registrations(find)');
}

export async function countCreatedSince(iso) {
  if (override) return override.countCreatedSince(iso);
  const { count, error } = await db().select('id', { count: 'exact', head: true }).gte('created_at', iso);
  if (error) throw new DatabaseError(`registrations(count): ${error.message}`, error);
  return count ?? 0;
}

/** The new row, or null when a pending registration for that email already exists. */
export async function insertRegistration(row) {
  if (override) return override.insert(row);
  const result = await db().insert(row).select().single();
  if (result.error?.code === UNIQUE_VIOLATION) return null;
  return check(result, 'registrations(insert)');
}

/** The updated row; null when it is gone or no longer in `expectedStatus`. */
export async function updateRegistration(id, patch, { expectedStatus } = {}) {
  if (override) return override.update(id, patch, expectedStatus);
  let query = db().update(patch).eq('id', id);
  if (expectedStatus) query = query.eq('status', expectedStatus);
  return check(await query.select().maybeSingle(), `registrations(update ${id})`);
}

export async function listRegistrations() {
  if (override) return override.list();
  return check(await db().select(LIST_COLUMNS).order('id', { ascending: false }).limit(500), 'registrations(list)');
}

export async function getRegistration(id) {
  if (override) return override.get(id);
  return check(await db().select('*').eq('id', id).maybeSingle(), `registrations(get ${id})`);
}

/** True when a row was deleted. */
export async function removeRegistration(id) {
  if (override) return override.remove(id);
  const data = check(await db().delete().eq('id', id).select('id'), `registrations(delete ${id})`);
  return data.length > 0;
}

// ---- Questionnaire link (research R3): id.HMAC(id, version, expiry); nothing is stored. ----

function signature(row) {
  return signQuestionnaireLink(`${row.id}.${row.link_version}.${Date.parse(row.link_expires_at)}`);
}

export function hasActiveLink(row) {
  return row.status === 'paid' && !!row.link_expires_at && Date.parse(row.link_expires_at) > Date.now();
}

export function createLinkToken(row) {
  return `${row.id}.${signature(row)}`;
}

/** The registration a token opens, or null (forged, expired, revoked or already used). */
export async function readLinkToken(token) {
  const match = typeof token === 'string' && token.match(/^(\d{1,15})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return null;
  const row = await getRegistration(Number(match[1]));
  if (!row || !hasActiveLink(row)) return null;
  const expected = Buffer.from(signature(row));
  const given = Buffer.from(match[2]);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given) ? row : null;
}
