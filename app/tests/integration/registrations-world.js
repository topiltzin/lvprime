// In-memory fakes shared by the registration tests: table, sign-in and email.
import { startTestServer } from './helpers.js';
import { setSignInForTests } from '../../server/auth.js';
import { setAccountsForTests } from '../../server/lib/customer-data.js';
import { setEmailSenderForTests } from '../../server/lib/email.js';
import { setRegistrationsForTests } from '../../server/lib/registrations.js';

export const PAYMENT_ENV = {
  PAYMENT_ACCOUNT_HOLDER: 'Test Holder',
  PAYMENT_IBAN: 'EE00 0000 0000 0000 0000',
  COACH_EMAIL: 'coach@example.com',
  COACH_WHATSAPP: '+3720000000',
};

export const VALID = {
  name: 'Ana López',
  birthDate: '1990-05-01',
  gender: 'female',
  email: 'ana@example.com',
  phone: '+372 5555 5555',
  planId: 'premium',
  lang: 'es',
  privacyAccepted: true,
};

export async function setup(t) {
  Object.assign(process.env, PAYMENT_ENV, { COACH_AUTH_DISABLED: 'false', SESSION_SECRET: 'test-secret', APP_URL: 'https://app.test' });
  const rows = new Map();
  const emails = [];
  const world = { rows, emails, failEmail: false };
  let nextId = 1;
  const copy = (row) => (row ? structuredClone(row) : null);

  setRegistrationsForTests({
    async findPendingByEmail(email) {
      return copy([...rows.values()].find((r) => r.email === email && r.status === 'pending'));
    },
    async findLatestForClient(slug, email) {
      const newest = [...rows.values()].reverse();
      return copy(newest.find((r) => r.client_slug === slug) ?? newest.find((r) => r.email === email));
    },
    async removeFor(slug, email) {
      for (const r of [...rows.values()]) if (r.client_slug === slug || r.email === email) rows.delete(r.id);
    },
    async countCreatedSince(iso) {
      return [...rows.values()].filter((r) => r.created_at >= iso).length;
    },
    async insert(data) {
      const row = { id: nextId++, status: 'pending', created_at: new Date().toISOString(), link_version: 1, parq_flag: false, ...data };
      rows.set(row.id, row);
      return copy(row);
    },
    async update(id, patch, expectedStatus) {
      const row = rows.get(id);
      if (!row || (expectedStatus && row.status !== expectedStatus)) return null;
      Object.assign(row, patch);
      return copy(row);
    },
    async list() {
      return [...rows.values()].reverse().map(({ parq, lifestyle, ...r }) => ({ ...r }));
    },
    async get(id) {
      return copy(rows.get(id));
    },
    async remove(id) {
      return rows.delete(id);
    },
  });
  setEmailSenderForTests(async (message) => {
    if (world.failEmail) throw new Error('provider down');
    emails.push(message);
  });
  setSignInForTests(async (email) => ({ user: { id: email.startsWith('coach') ? 'coach-1' : 'user-ana', email } }));
  setAccountsForTests({
    async getByAuthUserId(id) {
      return id === 'user-ana' ? { slug: 'ana', auth_user_id: id, must_change_password: false, archived_at: null } : null;
    },
  });

  const server = await startTestServer(() => {});
  t.after(async () => {
    await server.close();
    setRegistrationsForTests(null);
    setEmailSenderForTests(null);
    setSignInForTests(null);
    setAccountsForTests(null);
  });

  world.call = async (method, path, body, cookie) => {
    const res = await fetch(`${server.baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
  };
  world.signIn = async (email) => (await world.call('POST', '/api/login', { email, password: 'Whatever-1' })).cookie;
  return world;
}
