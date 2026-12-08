/**
 * Data Access Layer for customer data on Supabase PostgreSQL.
 * See specs/006-customer-data-storage/contracts/data-api-layer.md for the
 * full contract this module implements.
 *
 * Server-only: imports @supabase/supabase-js with SUPABASE_SECRET_KEY, which
 * must never reach the browser bundle. Only import this from app/server/*.
 */
import { getSupabaseClient } from './database-client.js';
import { computeContentHash, verifyContentHash } from '../hash-utils.js';
import { resolveCoachSync } from '../sync-engine.js';
import { computeClientSignals } from './client-signals.js';
import { deriveWeekState, validateNextWeekNumber } from './week-lock-rule.js';
import {
  extractFeedbackTemplate,
  parseFeedbackEntries,
  parseProgramGoal,
  upsertFeedbackEntryText,
  setEntryCompleted,
  setEntryNotes,
  findFeedbackEntryBlock,
  notReportedValue,
  completedYesValue,
} from '../markdown-parser.js';

// ---- Error classes (contracts/data-api-layer.md "Error Handling") ----

export class CustomerNotFoundError extends Error {
  constructor(slug) {
    super(`Customer not found: ${slug}`);
    this.name = 'CustomerNotFoundError';
    this.code = 'CUSTOMER_NOT_FOUND';
  }
}

export class CustomerExistsError extends Error {
  constructor(slug) {
    super(`Customer already exists: ${slug}`);
    this.name = 'CustomerExistsError';
    this.code = 'CUSTOMER_EXISTS';
    this.slug = slug;
  }
}

export class ValidationError extends Error {
  constructor(field, message) {
    super(`Validation error on ${field}: ${message}`);
    this.name = 'ValidationError';
    this.code = 'VALIDATION_ERROR';
    this.field = field;
  }
}

export class WeekNotFoundError extends Error {
  constructor(slug, weekNumber) {
    super(`No program for ${slug} week ${weekNumber}`);
    this.name = 'WeekNotFoundError';
    this.code = 'WEEK_NOT_FOUND';
    this.weekNumber = weekNumber;
  }
}

export { WeekLockedError, WeekNumberGapError } from './week-lock-rule.js';

export class DatabaseError extends Error {
  constructor(message, cause) {
    super(`Database error: ${message}`);
    this.name = 'DatabaseError';
    this.code = 'DATABASE_ERROR';
    this.cause = cause;
  }
}

// ---- Validation helpers ----

// Per contracts/database-schema.md customers table constraint.
const SLUG_REGEX = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

function assertValidSlug(slug) {
  if (typeof slug !== 'string' || slug.length < 3 || slug.length > 100 || !SLUG_REGEX.test(slug)) {
    throw new ValidationError('slug', `must be lowercase alphanumeric with hyphens, 3-100 chars, got "${slug}"`);
  }
}

// Programs and Notes: 500KB (data-model.md). NutritionPlan keeps the
// pre-existing 100KB limit from specs/005-nutrition-plan-tab FR-008 so
// this migration doesn't change that feature's behavior.
const MAX_CONTENT_BYTES = 500 * 1024;
const MAX_NUTRITION_BYTES = 100 * 1024;

function assertContentSize(content, field, maxBytes = MAX_CONTENT_BYTES) {
  if (typeof content !== 'string' || content.length === 0) {
    throw new ValidationError(field, 'content must be a non-empty string');
  }
  if (Buffer.byteLength(content, 'utf8') > maxBytes) {
    throw new ValidationError(field, `content MUST NOT exceed ${Math.round(maxBytes / 1024)}KB`);
  }
}

function dbError(context, error) {
  return new DatabaseError(`${context}: ${error.message}`, error);
}

// ---- Core read functions (contracts/data-api-layer.md) ----

export async function getCustomer(slug) {
  assertValidSlug(slug);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.from('customers').select('*').eq('slug', slug).maybeSingle();
  if (error) throw dbError(`getCustomer(${slug})`, error);
  if (!data) throw new CustomerNotFoundError(slug);
  return data;
}

// Callers that already resolved the customer row (e.g. a route handler's 404
// check) pass it through to skip a redundant slug -> customer round trip.
function resolveCustomer(slug, customer) {
  return customer ?? getCustomer(slug);
}

// "ById" variants take an already-resolved customer_id and skip the slug ->
// customer lookup. Used internally (getCustomerFullProfile, writes) to
// run the 4 per-customer queries in parallel via Promise.all instead of each
// one separately re-resolving the customer — that redundant resolution was
// turning 1 logical "load a customer" into ~9 sequential Supabase round
// trips and blowing past the <500ms target (spec SC-004). The public
// getCustomerXxx(slug) functions below are unchanged for other callers.

// programs holds one row per (customer, week_number); weekNumber = null means
// the current week, i.e. the highest week_number (specs/010 data-model.md).
async function getCustomerProgramById(customerId, weekNumber = null) {
  const supabase = getSupabaseClient();
  let query = supabase.from('programs').select('*').eq('customer_id', customerId);
  query =
    weekNumber == null
      ? query.order('week_number', { ascending: false }).limit(1)
      : query.eq('week_number', weekNumber);
  const { data, error } = await query.maybeSingle();
  if (error) throw dbError(`getCustomerProgramById(${customerId}, ${weekNumber})`, error);
  return data || null;
}

async function listProgramWeeksById(customerId) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('programs')
    .select('week_number, updated_at')
    .eq('customer_id', customerId);
  if (error) throw dbError(`listProgramWeeksById(${customerId})`, error);
  return programWeeksFromRows(data);
}

// programs rows ({ week_number, updated_at }) -> week list with current/locked state.
function programWeeksFromRows(rows) {
  const updatedAtByWeek = new Map((rows || []).map((r) => [r.week_number, r.updated_at]));
  return deriveWeekState([...updatedAtByWeek.keys()]).map((w) => ({
    ...w,
    updatedAt: updatedAtByWeek.get(w.weekNumber),
  }));
}

async function getMaxProgramWeek(customerId) {
  const weeks = await listProgramWeeksById(customerId);
  return weeks.length ? weeks[weeks.length - 1].weekNumber : 0;
}

async function getCustomerFeedbackById(customerId) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('feedbacks')
    .select('content, updated_at')
    .eq('customer_id', customerId)
    .maybeSingle();
  if (error) throw dbError(`getCustomerFeedbackById(${customerId})`, error);
  return feedbackFromRow(data);
}

// A feedbacks row ({ content, updated_at } or null) -> parsed entries + template.
function feedbackFromRow(row) {
  const content = row ? row.content : '';
  const entries = parseFeedbackEntries(content);
  return {
    content,
    entries,
    template: extractFeedbackTemplate(content, entries),
    updatedAt: row ? row.updated_at : null,
  };
}

async function getCustomerNotesById(customerId) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.from('notes').select('*').eq('customer_id', customerId).maybeSingle();
  if (error) throw dbError(`getCustomerNotesById(${customerId})`, error);
  return data || null;
}

async function getCustomerNutritionPlanById(customerId) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('nutrition_plans')
    .select('*')
    .eq('customer_id', customerId)
    .maybeSingle();
  if (error) throw dbError(`getCustomerNutritionPlanById(${customerId})`, error);
  return data || null;
}

export async function getCustomerProgram(slug, weekNumber = null, { customer } = {}) {
  customer = await resolveCustomer(slug, customer);
  return getCustomerProgramById(customer.id, weekNumber);
}

/** [{ weekNumber, isCurrent, isLocked, updatedAt }] ascending; [] when no program. */
export async function listCustomerProgramWeeks(slug) {
  const customer = await getCustomer(slug);
  return listProgramWeeksById(customer.id);
}

/** Program row plus derived lock state for one week; throws WeekNotFoundError if absent. */
export async function getCustomerProgramWeek(slug, weekNumber) {
  const customer = await getCustomer(slug);
  const [row, weeks] = await Promise.all([
    getCustomerProgramById(customer.id, weekNumber),
    listProgramWeeksById(customer.id),
  ]);
  if (!row) throw new WeekNotFoundError(slug, weekNumber);
  const state = weeks.find((w) => w.weekNumber === weekNumber);
  return { ...row, isCurrent: state.isCurrent, isLocked: state.isLocked };
}

/**
 * Feedback is stored as raw markdown (feedbacks.content), not a fixed JSON
 * shape — each customer's feedback.md defines its own field template (see
 * markdown-parser.js). This mirrors what app/server/index.js's
 * handleGetCustomer currently does via fs.readFileSync + parseFeedbackEntries.
 */
export async function getCustomerFeedback(slug, { customer } = {}) {
  customer = await resolveCustomer(slug, customer);
  return getCustomerFeedbackById(customer.id);
}

export async function getCustomerNotes(slug, { customer } = {}) {
  customer = await resolveCustomer(slug, customer);
  return getCustomerNotesById(customer.id);
}

export async function getCustomerNutritionPlan(slug, { customer } = {}) {
  customer = await resolveCustomer(slug, customer);
  return getCustomerNutritionPlanById(customer.id);
}

/**
 * Loads a full customer profile (customer row + program + notes +
 * nutrition_plan + feedback) with the 4 related-table queries run in
 * parallel — this is what handleGetCustomer in server/index.js should call
 * instead of resolving the customer once and then calling getCustomerProgram/
 * getCustomerNotes/getCustomerNutritionPlan/getCustomerFeedback separately
 * (each of which would otherwise redundantly re-resolve the customer).
 */
// One round trip: the customer row with every related table embedded. The
// programs table is embedded twice — the current (highest) week in full, and
// just week_number/updated_at for the week list — so older weeks' content
// isn't transferred.
export async function getCustomerFullProfile(slug) {
  assertValidSlug(slug);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('customers')
    .select(
      '*, current_program:programs(*), program_weeks:programs(week_number, updated_at), ' +
        'notes(*), nutrition_plans(*), feedbacks(content, updated_at)'
    )
    .eq('slug', slug)
    .order('week_number', { referencedTable: 'current_program', ascending: false })
    .limit(1, { referencedTable: 'current_program' })
    .maybeSingle();
  if (error) throw dbError(`getCustomerFullProfile(${slug})`, error);
  if (!data) throw new CustomerNotFoundError(slug);

  const { current_program, program_weeks, notes, nutrition_plans, feedbacks, ...customer } = data;
  return {
    customer,
    program: firstEmbedded(current_program),
    programWeeks: programWeeksFromRows(program_weeks),
    notes: firstEmbedded(notes),
    nutritionPlan: firstEmbedded(nutrition_plans),
    feedback: feedbackFromRow(firstEmbedded(feedbacks)),
  };
}

// ---- List all customers (replaces customers-repo.js's listCustomers + SQLite index) ----

const DIFFICULTY_SCORE = {
  fácil: 1,
  facil: 1,
  easy: 1,
  moderada: 2,
  moderate: 2,
  difícil: 3,
  dificil: 3,
  hard: 3,
  brutal: 4,
};

/**
 * Computes the completion-rate and difficulty/energy trend directly from
 * parseFeedbackEntries() output. Replaces db.js's getFeedbackTrend, which
 * operated on SQLite-indexed rows (completed stored as 1/0/null there vs a
 * real boolean/null here).
 */
export function computeFeedbackTrend(entries) {
  const rows = entries.filter((r) => r.raw_matched);
  const withCompleted = rows.filter((r) => r.completed != null);
  const completionRate = withCompleted.length
    ? withCompleted.filter((r) => r.completed === true).length / withCompleted.length
    : null;
  const points = rows.map((r) => ({
    date: r.entry_date,
    completed: r.completed,
    difficulty: r.difficulty,
    difficultyScore: r.difficulty ? DIFFICULTY_SCORE[r.difficulty.trim().toLowerCase()] ?? null : null,
  }));
  return { completionRate, points };
}

// A to-one embed comes back as an object (unique customer_id) and a to-many
// embed as an array; normalize both to "the first row or null".
function firstEmbedded(value) {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

/**
 * Replaces customers-repo.js's listCustomers() (which reindexed from the
 * filesystem into SQLite then read back). One round trip: the latest program
 * week, notes and feedback are embedded per customer via their customer_id
 * foreign keys, instead of 1 + 3 queries per customer.
 */
export async function listAllCustomers() {
  const supabase = getSupabaseClient();
  const { data: customers, error } = await supabase
    .from('customers')
    // customers.* rather than named columns: archived_at only exists once
    // migrations/014-customer-archive.sql has run, and this must work either way.
    .select('*, programs(content, week_number, updated_at), notes(id), feedbacks(content)')
    .order('name')
    .order('week_number', { referencedTable: 'programs', ascending: false })
    .limit(1, { referencedTable: 'programs' });
  if (error) throw dbError('listAllCustomers', error);

  return customers.map((customer) => {
    const program = firstEmbedded(customer.programs);
    const feedback = firstEmbedded(customer.feedbacks);
    const entries = feedback?.content ? parseFeedbackEntries(feedback.content) : [];
    const lastMatched = entries.findLast((e) => e.raw_matched && e.entry_date_iso);

    return {
      slug: customer.slug,
      displayName: customer.name,
      archivedAt: customer.archived_at ?? null,
      hasProgram: !!program,
      hasNotes: !!firstEmbedded(customer.notes),
      programGoal: program?.content ? parseProgramGoal(program.content) : null,
      lastFeedbackDate: lastMatched ? lastMatched.entry_date_iso : null,
      signals: computeClientSignals(entries, {
        weekNumber: program?.week_number ?? null,
        weekUpdatedAt: program?.updated_at ?? null,
      }),
    };
  });
}

// ---- Archive / restore (migrations/014-customer-archive.sql) ----

export class ArchiveUnavailableError extends Error {}

/** Sets or clears customers.archived_at; returns the new value (ISO string or null). */
export async function setCustomerArchived(slug, archived) {
  assertValidSlug(slug);
  const archivedAt = archived ? new Date().toISOString() : null;
  const { data, error } = await getSupabaseClient()
    .from('customers')
    .update({ archived_at: archivedAt, updated_at: new Date().toISOString() })
    .eq('slug', slug)
    .select('slug, archived_at')
    .maybeSingle();
  if (error) {
    // Undefined column: the 014 migration hasn't been run yet.
    if (error.code === '42703' || error.code === 'PGRST204') throw new ArchiveUnavailableError(error.message);
    throw dbError(`setCustomerArchived(${slug})`, error);
  }
  if (!data) throw new CustomerNotFoundError(slug);
  return data.archived_at;
}

// ---- Customer sign-in accounts (specs/015-login-coach-customer-roles) ----

export class AccessExistsError extends Error {
  constructor(slug) {
    super(`Customer already has sign-in access: ${slug}`);
    this.name = 'AccessExistsError';
    this.code = 'ACCESS_EXISTS';
  }
}

export class AccountsUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AccountsUnavailableError';
    this.code = 'ACCOUNTS_UNAVAILABLE';
  }
}

function accountsError(where, error) {
  // Undefined column: the 017 migration hasn't been run yet.
  if (error.code === '42703' || error.code === 'PGRST204') return new AccountsUnavailableError(error.message);
  return dbError(where, error);
}

// Test-only: replaces the account lookups below with an in-memory store
// ({ getByAuthUserId, getAccess, link, setMustChange, create, getName, rename, purge }); pass null to restore.
let accountsOverride = null;
export function setAccountsForTests(impl) {
  accountsOverride = impl || null;
}

/** The customer row linked to a Supabase Auth user, or null when the user is not a customer. */
export async function getCustomerByAuthUserId(userId) {
  if (accountsOverride) return accountsOverride.getByAuthUserId(userId);
  const { data, error } = await getSupabaseClient()
    .from('customers')
    .select('slug, name, archived_at, must_change_password, updated_at')
    .eq('auth_user_id', userId)
    .maybeSingle();
  if (error) throw accountsError('getCustomerByAuthUserId', error);
  return data;
}

/** { hasAccess, authUserId, mustChangePassword } for a customer slug. */
export async function getCustomerAccess(slug) {
  assertValidSlug(slug);
  if (accountsOverride) return accountsOverride.getAccess(slug);
  const { data, error } = await getSupabaseClient()
    .from('customers')
    .select('auth_user_id, must_change_password')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw accountsError(`getCustomerAccess(${slug})`, error);
  if (!data) throw new CustomerNotFoundError(slug);
  return {
    hasAccess: !!data.auth_user_id,
    authUserId: data.auth_user_id,
    mustChangePassword: !!data.must_change_password,
  };
}

/** Links a customer to an Auth user; they must set their own password at first sign-in. */
export async function linkCustomerAccount(slug, authUserId) {
  assertValidSlug(slug);
  if (accountsOverride) return accountsOverride.link(slug, authUserId);
  const { data, error } = await getSupabaseClient()
    .from('customers')
    .update({ auth_user_id: authUserId, must_change_password: true, updated_at: new Date().toISOString() })
    .eq('slug', slug)
    .is('auth_user_id', null)
    .select('slug')
    .maybeSingle();
  if (error) throw accountsError(`linkCustomerAccount(${slug})`, error);
  if (!data) {
    // No row updated: either the slug is unknown or it already has an account.
    await getCustomerAccess(slug);
    throw new AccessExistsError(slug);
  }
}

export async function setMustChangePassword(slug, value) {
  assertValidSlug(slug);
  if (accountsOverride) return accountsOverride.setMustChange(slug, !!value);
  const { data, error } = await getSupabaseClient()
    .from('customers')
    .update({ must_change_password: !!value, updated_at: new Date().toISOString() })
    .eq('slug', slug)
    .select('slug')
    .maybeSingle();
  if (error) throw accountsError(`setMustChangePassword(${slug})`, error);
  if (!data) throw new CustomerNotFoundError(slug);
}

// ---- Coach corrections and deletion (specs/021-edit-delete-clients) ----

export async function getCustomerName(slug) {
  assertValidSlug(slug);
  if (accountsOverride) return accountsOverride.getName(slug);
  return (await getCustomer(slug)).name;
}

export async function renameCustomer(slug, name) {
  assertValidSlug(slug);
  if (accountsOverride) return accountsOverride.rename(slug, name);
  const { data, error } = await getSupabaseClient()
    .from('customers')
    .update({ name, updated_at: new Date().toISOString() })
    .eq('slug', slug)
    .select('slug')
    .maybeSingle();
  if (error) throw dbError(`renameCustomer(${slug})`, error);
  if (!data) throw new CustomerNotFoundError(slug);
}

const TABLES_BY_CUSTOMER_ID = ['programs', 'feedbacks', 'notes', 'nutrition_plans', 'offline_queue_entries', 'sync_events'];

/** Deletes a client's rows for good. Tables keyed by slug cascade from the client row. */
export async function purgeCustomer(slug) {
  assertValidSlug(slug);
  if (accountsOverride) return accountsOverride.purge(slug);
  const supabase = getSupabaseClient();
  const { id } = await getCustomer(slug);
  for (const table of TABLES_BY_CUSTOMER_ID) {
    const { error } = await supabase.from(table).delete().eq('customer_id', id);
    // A table that was never created holds nothing of this client.
    if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw dbError(`purgeCustomer(${slug}) ${table}`, error);
  }
  const { error } = await supabase.from('customers').delete().eq('id', id);
  if (error) throw dbError(`purgeCustomer(${slug})`, error);
}

// ---- Customer upsert (used by the migration script) ----

export async function upsertCustomer(slug, name) {
  assertValidSlug(slug);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('customers')
    .upsert({ slug, name, updated_at: new Date().toISOString() }, { onConflict: 'slug' })
    .select()
    .single();
  if (error) throw dbError(`upsertCustomer(${slug})`, error);
  return data;
}

/** Inserts a new customer; throws CustomerExistsError when the slug is taken. */
export async function createCustomer(slug, name) {
  assertValidSlug(slug);
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed || trimmed.length > 255) throw new ValidationError('name', 'must be 1-255 characters');
  if (accountsOverride?.create) return accountsOverride.create(slug, trimmed);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.from('customers').insert({ slug, name: trimmed }).select().single();
  if (error) {
    if (error.code === '23505') throw new CustomerExistsError(slug);
    throw dbError(`createCustomer(${slug})`, error);
  }
  return data;
}

// ---- Write functions (contracts/data-api-layer.md) ----

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function writeFeedbackContent(customerId, content, context) {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('feedbacks')
    .upsert(
      { customer_id: customerId, content, updated_at: new Date().toISOString() },
      { onConflict: 'customer_id' }
    );
  if (error) throw dbError(context, error);
}

/** The last parsed entry with this date + label (same matching as findFeedbackEntryBlock). */
function findParsedEntry(content, date, label) {
  const wanted = (label || '').trim().toLowerCase();
  const matches = parseFeedbackEntries(content).filter(
    (e) => e.entry_date === date && (e.label || '').trim().toLowerCase() === wanted
  );
  return matches[matches.length - 1];
}

/**
 * DB-backed replacement for feedback-writer.js's appendFeedbackEntry(slug,
 * displayName, {date, label, fields}): reads feedbacks.content, derives that
 * customer's own template, formats the entry and upserts it. An existing entry
 * with the same date + label is replaced instead of appended (specs/012 FR-009),
 * so one session never counts twice. Returns { entry, created }.
 * Field-level validation (required fields, Completed Yes/No) stays in
 * validateFeedbackSubmission — called by the route handler before this; this
 * function only checks `date`. Pass { customer, feedback } when the caller
 * already loaded them (the route handler reads the template to validate).
 */
export async function addFeedbackEntry(slug, displayName, { date, label, fields }, { customer, feedback } = {}) {
  if (!DATE_RE.test(date)) throw new ValidationError('date', 'must be in YYYY-MM-DD format');

  customer = await resolveCustomer(slug, customer);
  const existing = feedback ?? (await getCustomerFeedbackById(customer.id));
  const { content, replaced } = upsertFeedbackEntryText(
    existing.content,
    existing.template,
    { date, label, fieldValues: fields },
    `# ${displayName} - Feedback & Progress Log`
  );
  await writeFeedbackContent(customer.id, content, `addFeedbackEntry(${slug})`);

  return { entry: findParsedEntry(content, date, label), created: !replaced };
}

/**
 * "Mark done" on a Program day (specs/012 contracts/feedback-api.md): marks the
 * existing date + label entry completed (keeping its other values), or appends a
 * default entry: completed = yes, every other template field = "not reported".
 * Returns { entry, created }.
 */
export async function quickCompleteFeedbackEntry(slug, displayName, { date, label }, { customer } = {}) {
  if (!DATE_RE.test(date)) throw new ValidationError('date', 'must be in YYYY-MM-DD format');

  customer = await resolveCustomer(slug, customer);
  const existing = await getCustomerFeedbackById(customer.id);
  const { template } = existing;
  const context = `quickCompleteFeedbackEntry(${slug})`;

  const updated = setEntryCompleted(existing.content, template, { date, label });
  if (updated) {
    if (updated.changed) await writeFeedbackContent(customer.id, updated.content, context);
    return { entry: findParsedEntry(updated.content, date, label), created: false };
  }

  const fieldValues = {};
  for (const field of template.fields) {
    fieldValues[field] = /^complet/i.test(field.trim()) ? completedYesValue(template) : notReportedValue(template);
  }
  const { content } = upsertFeedbackEntryText(
    existing.content,
    template,
    { date, label, fieldValues },
    `# ${displayName} - Feedback & Progress Log`
  );
  await writeFeedbackContent(customer.id, content, context);
  return { entry: findParsedEntry(content, date, label), created: true };
}

export const MAX_DAY_NOTES_CHARS = 5000;

/**
 * The per-day notepad: saves one free-text note for the whole session as the notes
 * field of that date + label entry, so a day is always a single entry however often it
 * is edited. Only the notes field changes on an existing entry; a missing entry is
 * created with every other field "not reported" (completed included), so notes saved
 * before "Mark done" never count as a finished session. Returns { entry, created }.
 */
export async function saveDayNotes(slug, displayName, { date, label, notes }, { customer } = {}) {
  if (!DATE_RE.test(date)) throw new ValidationError('date', 'must be in YYYY-MM-DD format');
  if (typeof notes !== 'string') throw new ValidationError('notes', 'must be text');
  if (notes.length > MAX_DAY_NOTES_CHARS) {
    throw new ValidationError('notes', `must be ${MAX_DAY_NOTES_CHARS} characters or fewer`);
  }

  customer = await resolveCustomer(slug, customer);
  const existing = await getCustomerFeedbackById(customer.id);
  const { template } = existing;

  let content = existing.content;
  const created = !findFeedbackEntryBlock(content, { date, label });
  if (created) {
    const fieldValues = {};
    for (const field of template.fields) fieldValues[field] = notReportedValue(template);
    content = upsertFeedbackEntryText(
      content,
      template,
      { date, label, fieldValues },
      `# ${displayName} - Feedback & Progress Log`
    ).content;
  }

  const updated = setEntryNotes(content, template, { date, label, notes });
  await writeFeedbackContent(customer.id, updated.content, `saveDayNotes(${slug})`);
  return { entry: findParsedEntry(updated.content, date, label), created };
}

export async function updateCustomerNotes(slug, content) {
  assertContentSize(content, 'content', MAX_CONTENT_BYTES);
  const customer = await getCustomer(slug);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('notes')
    .upsert(
      { customer_id: customer.id, content, updated_at: new Date().toISOString() },
      { onConflict: 'customer_id' }
    )
    .select()
    .single();
  if (error) throw dbError(`updateCustomerNotes(${slug})`, error);
  return data;
}

/** weekNumber defaults to the current week (week 1 for a customer with none). */
export async function updateCustomerProgram(slug, content, weekNumber = null) {
  assertContentSize(content, 'content', MAX_CONTENT_BYTES);
  const customer = await getCustomer(slug);
  const maxWeek = await getMaxProgramWeek(customer.id);
  const targetWeek = weekNumber ?? Math.max(maxWeek, 1);
  validateNextWeekNumber(maxWeek, targetWeek);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('programs')
    .upsert(
      { customer_id: customer.id, week_number: targetWeek, content, updated_at: new Date().toISOString() },
      { onConflict: 'customer_id,week_number' }
    )
    .select()
    .single();
  if (error) throw dbError(`updateCustomerProgram(${slug})`, error);
  return data;
}

export async function updateCustomerNutritionPlan(slug, content) {
  assertContentSize(content, 'content', MAX_NUTRITION_BYTES);
  const customer = await getCustomer(slug);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('nutrition_plans')
    .upsert(
      { customer_id: customer.id, content, updated_at: new Date().toISOString() },
      { onConflict: 'customer_id' }
    )
    .select()
    .single();
  if (error) throw dbError(`updateCustomerNutritionPlan(${slug})`, error);
  return data;
}

// ---- Sync & offline queue functions (absorbs sync-engine.js/sync-state.js/offline-queue.js) ----

const SYNC_TABLE_BY_FILE_TYPE = { program: 'programs', notes: 'notes', nutrition_plan: 'nutrition_plans' };

function assertSyncFileType(fileType) {
  if (!SYNC_TABLE_BY_FILE_TYPE[fileType]) {
    throw new ValidationError('fileType', `must be 'program', 'notes', or 'nutrition_plan', got "${fileType}"`);
  }
}

/**
 * Coach uploads a new program/notes/nutrition_plan version. Implements the
 * same "coach-always-wins" conflict resolution as sync-engine.js's
 * resolveCoachSync, backed by the target table's version column instead of
 * a JSON file.
 *
 * For 'program', weekNumber picks the week (default: current). Writing to a
 * past week or skipping ahead throws WeekLockedError / WeekNumberGapError
 * before any version resolution — coach-always-wins never overrides a lock.
 */
export async function syncCoachWrite(
  slug,
  fileType,
  { weekNumber = null, currentVersion, content, contentHash },
  { customer } = {}
) {
  assertSyncFileType(fileType);
  if (!verifyContentHash(content, contentHash)) {
    throw new ValidationError('contentHash', 'does not match computed hash of content');
  }

  customer = await resolveCustomer(slug, customer);
  const table = SYNC_TABLE_BY_FILE_TYPE[fileType];
  const supabase = getSupabaseClient();

  let targetWeek = null;
  if (fileType === 'program') {
    const maxWeek = await getMaxProgramWeek(customer.id);
    targetWeek = weekNumber ?? Math.max(maxWeek, 1);
    validateNextWeekNumber(maxWeek, targetWeek);
  }

  let readQuery = supabase.from(table).select('version').eq('customer_id', customer.id);
  if (targetWeek != null) readQuery = readQuery.eq('week_number', targetWeek);
  const { data: existing, error: readError } = await readQuery.maybeSingle();
  if (readError) throw dbError(`syncCoachWrite(${slug}, ${fileType}) read`, readError);

  const serverVersion = existing ? existing.version : 0;
  const resolution = resolveCoachSync({ current_version: currentVersion }, serverVersion);

  const row = {
    customer_id: customer.id,
    content,
    version: resolution.new_version,
    content_hash: contentHash,
    last_writer: 'coach',
    sync_status: 'synced',
    updated_at: new Date().toISOString(),
  };
  if (targetWeek != null) row.week_number = targetWeek;
  const { error: writeError } = await supabase
    .from(table)
    .upsert(row, { onConflict: targetWeek != null ? 'customer_id,week_number' : 'customer_id' });
  if (writeError) throw dbError(`syncCoachWrite(${slug}, ${fileType}) write`, writeError);

  await recordSyncEvent(slug, fileType, resolution.conflicted ? 'sync_conflict' : 'sync_success', {
    source: 'coach',
    weekNumber: targetWeek,
    versionFrom: serverVersion,
    versionTo: resolution.new_version,
    contentHash,
    conflictDescription: resolution.conflicted ? resolution.message : undefined,
  }, { customer });

  return {
    status: 'synced',
    weekNumber: targetWeek,
    newVersion: resolution.new_version,
    conflicted: resolution.conflicted,
    serverVersion,
  };
}

/** Replaces sync-state.js's getSyncState. For 'program', weekNumber defaults to the current week. */
export async function getSyncState(slug, fileType, weekNumber = null, { customer } = {}) {
  assertSyncFileType(fileType);
  customer = await resolveCustomer(slug, customer);
  const table = SYNC_TABLE_BY_FILE_TYPE[fileType];
  const supabase = getSupabaseClient();
  let query = supabase
    .from(table)
    .select('version, sync_status, last_writer, content_hash, updated_at')
    .eq('customer_id', customer.id);
  if (fileType === 'program') {
    query =
      weekNumber == null
        ? query.order('week_number', { ascending: false }).limit(1)
        : query.eq('week_number', weekNumber);
  }
  const { data, error } = await query.maybeSingle();
  if (error) throw dbError(`getSyncState(${slug}, ${fileType})`, error);
  if (!data) return null;
  return {
    version: data.version,
    syncStatus: data.sync_status,
    lastWriter: data.last_writer,
    contentHash: data.content_hash,
    updatedAt: data.updated_at,
  };
}

const QUEUE_FILE_TYPES = new Set(['program', 'notes']);
const HASH_RE = /^[a-f0-9]{64}$/i;

function validateOfflineQueueEntry(entry) {
  if (!entry || typeof entry !== 'object') throw new ValidationError('entry', 'must be an object');
  if (!Number.isInteger(entry.sequence)) throw new ValidationError('sequence', 'is required and must be an integer');
  if (!entry.timestamp || isNaN(new Date(entry.timestamp).getTime())) {
    throw new ValidationError('timestamp', `must be a valid ISO8601 string, got "${entry.timestamp}"`);
  }
  if (!entry.action) throw new ValidationError('action', 'is required');
  if (!HASH_RE.test(entry.content_hash || '')) {
    throw new ValidationError('content_hash', `must be a SHA256 hex string (64 chars), got "${entry.content_hash}"`);
  }
  if (!(entry.content_size_bytes > 0)) {
    throw new ValidationError('content_size_bytes', 'must be > 0');
  }
}

/** Replaces offline-queue.js's queueChange. */
export async function queueOfflineChange(slug, fileType, entry) {
  if (!QUEUE_FILE_TYPES.has(fileType)) {
    throw new ValidationError('fileType', `must be 'program' or 'notes', got "${fileType}"`);
  }
  validateOfflineQueueEntry(entry);

  const customer = await getCustomer(slug);
  const supabase = getSupabaseClient();

  const existingQueue = await getOfflineQueue(slug, fileType);
  const maxSequence = existingQueue.length ? Math.max(...existingQueue.map((e) => e.sequence)) : 0;
  const expectedSequence = maxSequence + 1;
  if (entry.sequence !== expectedSequence) {
    if (expectedSequence === 1) {
      throw new ValidationError('sequence', `First sequence must be 1, got ${entry.sequence}`);
    }
    throw new ValidationError('sequence', `Sequence gap: expected ${expectedSequence}, got ${entry.sequence}`);
  }

  const currentWeek = fileType === 'program' ? await getMaxProgramWeek(customer.id) : null;

  const { error: insertError } = await supabase.from('offline_queue_entries').insert({
    customer_id: customer.id,
    file_type: fileType,
    week_number: currentWeek,
    sequence: entry.sequence,
    queued_at: entry.timestamp,
    action: entry.action,
    content_hash: entry.content_hash,
    content_size_bytes: entry.content_size_bytes,
    description: entry.description || null,
  });
  if (insertError) throw dbError(`queueOfflineChange(${slug}, ${fileType})`, insertError);

  const table = SYNC_TABLE_BY_FILE_TYPE[fileType];
  let statusQuery = supabase.from(table).update({ sync_status: 'pending' }).eq('customer_id', customer.id);
  if (currentWeek != null) statusQuery = statusQuery.eq('week_number', currentWeek);
  const { error: statusError } = await statusQuery;
  if (statusError) throw dbError(`queueOfflineChange(${slug}, ${fileType}) status update`, statusError);
}

/** Replaces offline-queue.js's getQueue. */
export async function getOfflineQueue(slug, fileType) {
  const customer = await getCustomer(slug);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('offline_queue_entries')
    .select('*')
    .eq('customer_id', customer.id)
    .eq('file_type', fileType)
    .order('sequence', { ascending: true });
  if (error) throw dbError(`getOfflineQueue(${slug}, ${fileType})`, error);
  return data || [];
}

/** Replaces offline-queue.js's clearQueue. */
export async function clearOfflineQueue(slug, fileType) {
  const customer = await getCustomer(slug);
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('offline_queue_entries')
    .delete()
    .eq('customer_id', customer.id)
    .eq('file_type', fileType);
  if (error) throw dbError(`clearOfflineQueue(${slug}, ${fileType})`, error);
}

/** Replaces sync-state.js's recordSyncEvent. */
export async function recordSyncEvent(slug, fileType, eventType, metadata = {}, { customer } = {}) {
  customer = await resolveCustomer(slug, customer);
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('sync_events').insert({
    customer_id: customer.id,
    file_type: fileType,
    week_number: metadata.weekNumber ?? null,
    event_type: eventType,
    source: metadata.source || null,
    version_from: metadata.versionFrom ?? null,
    version_to: metadata.versionTo ?? null,
    conflict_description: metadata.conflictDescription || null,
    error_message: metadata.errorMessage || null,
    content_hash: metadata.contentHash || null,
  });
  if (error) throw dbError(`recordSyncEvent(${slug}, ${fileType})`, error);
}

/** Replaces sync-state.js's getRecentSyncEvents. */
export async function getRecentSyncEvents(slug, limit = 10) {
  const customer = await getCustomer(slug);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('sync_events')
    .select('*')
    .eq('customer_id', customer.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw dbError(`getRecentSyncEvents(${slug})`, error);
  return data || [];
}

// ---- Exercise library (specs/007-exercise-library-migration) ----

const EXERCISE_NAME_MAX = 255;
const VIDEO_URL_RE = /^https?:\/\//i;

function assertValidExerciseName(name) {
  if (typeof name !== 'string' || name.trim().length === 0 || name.length > EXERCISE_NAME_MAX) {
    throw new ValidationError('name', `must be a non-empty string of at most ${EXERCISE_NAME_MAX} chars, got "${name}"`);
  }
}

function assertValidVideoUrl(videoUrl) {
  if (videoUrl == null) return;
  if (typeof videoUrl !== 'string' || !VIDEO_URL_RE.test(videoUrl)) {
    throw new ValidationError('videoUrl', `must be an http(s) URL, got "${videoUrl}"`);
  }
}

/** Replaces exercise.md — every reference row, alphabetical by name. */
export async function listExercises() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.from('exercises').select('*').order('name');
  if (error) throw dbError('listExercises', error);
  return data || [];
}

/**
 * One query, returns a Map of trimmed/lowercased exercise name -> video_url,
 * excluding rows with no video_url set (contracts/exercise-data-api.md). This
 * is what parseProgramDetail() uses to resolve each workout exercise's
 * videoUrl without one DB round trip per exercise line.
 */
// The exercise library changes rarely and isn't customer-scoped, so the map is
// kept per server instance for a minute (and dropped on upsertExercise) instead
// of being re-read on every customer page load.
const VIDEO_MAP_TTL_MS = 60 * 1000;
let videoMapCache = null;

export async function getExerciseVideoLinkMap() {
  if (videoMapCache && Date.now() - videoMapCache.at < VIDEO_MAP_TTL_MS) return videoMapCache.promise;
  const promise = loadExerciseVideoLinkMap();
  videoMapCache = { at: Date.now(), promise };
  promise.catch(() => {
    if (videoMapCache?.promise === promise) videoMapCache = null;
  });
  return promise;
}

/** Test-only: forget the cached exercise video map. */
export function resetExerciseVideoLinkMapCache() {
  videoMapCache = null;
}

async function loadExerciseVideoLinkMap() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.from('exercises').select('name, video_url');
  if (error) throw dbError('getExerciseVideoLinkMap', error);
  const map = new Map();
  for (const row of data || []) {
    if (row.video_url) map.set(row.name.trim().toLowerCase(), row.video_url);
  }
  return map;
}

/**
 * Inserts a new exercise or updates the existing one matched case-insensitively
 * by name (spec FR-008). Looks the table up client-side rather than using
 * Supabase's ilike/onConflict filters — the library is small (~40-90 rows,
 * plan.md Scale/Scope) and this avoids ilike's %/_ wildcard-escaping footgun
 * for arbitrary exercise names.
 */
export async function upsertExercise(name, { category = null, videoUrl = null } = {}) {
  assertValidExerciseName(name);
  assertValidVideoUrl(videoUrl);

  const supabase = getSupabaseClient();
  const { data: rows, error: findError } = await supabase.from('exercises').select('id, name');
  if (findError) throw dbError(`upsertExercise(${name}) lookup`, findError);
  const existing = (rows || []).find((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase());

  const payload = { name, category, video_url: videoUrl, updated_at: new Date().toISOString() };
  const { data, error } = existing
    ? await supabase.from('exercises').update(payload).eq('id', existing.id).select().single()
    : await supabase.from('exercises').insert(payload).select().single();
  if (error) throw dbError(`upsertExercise(${name})`, error);
  videoMapCache = null;
  return data;
}

export { computeContentHash };
