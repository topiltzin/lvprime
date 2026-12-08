/**
 * Verifies that 020-registrations.sql has been applied (the SQL itself must be
 * run in the Supabase SQL Editor — the service key can't run DDL here).
 *
 * Run: node --env-file=.env.local server/migrations/020-registrations.js
 */
import { getSupabaseClient } from '../lib/database-client.js';

async function main() {
  const { count, error } = await getSupabaseClient()
    .from('registrations')
    .select('id, email, plan_id, status, link_version, link_expires_at, parq, lifestyle, parq_flag', { count: 'exact' })
    // Not head: true — a HEAD reply has no body, so a missing table would pass as "applied".
    .limit(1);
  if (error) {
    throw new Error(`registrations: ${error.message} — run server/migrations/020-registrations.sql in the Supabase SQL Editor first.`);
  }
  console.log(`Migration applied. ${count ?? 0} registration(s).`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
