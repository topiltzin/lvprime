import { getSupabaseClient } from './database-client.js';
import { DatabaseError } from './customer-data.js';

// Access to the `client_onboarding` table (specs/020). Answers are never logged.

// Test-only: replaces the queries below with an in-memory store
// ({ get, start, complete, saveNotes, remove }); pass null to restore.
let override = null;
export function setOnboardingForTests(impl) {
  override = impl || null;
}

const db = () => getSupabaseClient().from('client_onboarding');

function check({ data, error }, context) {
  if (error) throw new DatabaseError(`${context}: ${error.message}`, error);
  return data;
}

export async function getOnboarding(slug) {
  if (override) return override.get(slug);
  return check(await db().select('*').eq('customer_slug', slug).maybeSingle(), `onboarding(get ${slug})`);
}

/**
 * Whether this client still owes the form. False when it can't be read (for example before
 * the 021 migration): a client is never locked out of their program by this lookup.
 */
export async function isOnboardingPending(slug) {
  try {
    const row = await getOnboarding(slug);
    return !!row && !row.completed_at;
  } catch (err) {
    console.error('Onboarding status unavailable:', err.message);
    return false;
  }
}

/** Marks the client as owing the form; leaves an existing row alone. */
export async function startOnboarding(slug) {
  try {
    if (override) return await override.start(slug);
    check(await db().upsert({ customer_slug: slug }, { onConflict: 'customer_slug', ignoreDuplicates: true }), `onboarding(start ${slug})`);
  } catch (err) {
    // Giving access still works; only the form is not asked for.
    console.error('Onboarding not started:', err.message);
  }
}

/** The saved row, or null when the client no longer owes the form (double tap). */
export async function completeOnboarding(slug, patch) {
  if (override) return override.complete(slug, patch);
  return check(await db().update(patch).eq('customer_slug', slug).is('completed_at', null).select().maybeSingle(), `onboarding(complete ${slug})`);
}

export async function saveCoachNotes(slug, notes) {
  if (override) return override.saveNotes(slug, notes);
  return check(await db().update({ coach_notes: notes }).eq('customer_slug', slug).select().maybeSingle(), `onboarding(notes ${slug})`);
}

export async function removeOnboarding(slug) {
  if (override) return override.remove(slug);
  check(await db().delete().eq('customer_slug', slug), `onboarding(delete ${slug})`);
}
