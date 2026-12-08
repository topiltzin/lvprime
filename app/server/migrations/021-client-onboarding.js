/**
 * Verifies that 021-client-onboarding.sql has been applied (the SQL itself must be
 * run in the Supabase SQL Editor — the service key can't run DDL here).
 *
 * Run: node --env-file=.env.local server/migrations/021-client-onboarding.js
 */
import { getSupabaseClient } from '../lib/database-client.js';

async function check(table, columns) {
  // Not head: true — a HEAD reply has no body, so a missing table would pass as "applied".
  const { error } = await getSupabaseClient().from(table).select(columns).limit(1);
  if (error) {
    throw new Error(`${table}: ${error.message} — run server/migrations/021-client-onboarding.sql in the Supabase SQL Editor first.`);
  }
}

async function main() {
  await check('client_onboarding', 'customer_slug, completed_at, answers, parq_flag, coach_notes');
  await check('registrations', 'client_slug');
  console.log('Migration applied.');
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
