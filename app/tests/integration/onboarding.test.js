import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, VALID } from './registrations-world.js';
import { setAdminForTests } from '../../server/auth.js';
import { setAccountsForTests } from '../../server/lib/customer-data.js';
import { setOnboardingForTests } from '../../server/lib/onboarding.js';
import { SECTIONS, validateOnboarding } from '../../src/lib/onboarding.js';

// Every question answered; free text carries a marker that must never leave the app.
const ANSWERS = Object.fromEntries(
  SECTIONS.flatMap((s) => s.questions).map((q) => [
    q.id,
    { yesno: false, number: q.min, text: 'secret-answer', choice: q.options?.[0].value, multi: [q.options?.[0].value] }[q.type],
  ]),
);

async function world(t) {
  const w = await setup(t);
  const rows = new Map();
  const customers = new Map();
  const users = new Map();
  Object.assign(w, { onboarding: rows, customers, users });

  setOnboardingForTests({
    get: async (slug) => structuredClone(rows.get(slug)) ?? null,
    start: async (slug) => void (rows.has(slug) || rows.set(slug, { customer_slug: slug, completed_at: null })),
    complete: async (slug, patch) => {
      const row = rows.get(slug);
      return row && !row.completed_at ? Object.assign(row, patch) : null;
    },
    saveNotes: async (slug, notes) => (rows.has(slug) ? Object.assign(rows.get(slug), { coach_notes: notes }) : null),
    remove: async (slug) => void rows.delete(slug),
  });
  setAdminForTests({
    createUser: async (email) => {
      if (users.has(email)) return { error: 'email_taken' };
      users.set(email, { id: 'user-ana', email });
      return { user: users.get(email) };
    },
    getEmail: async (id) => ({ email: [...users.values()].find((u) => u.id === id)?.email ?? null }),
    deleteUser: async () => ({}),
    setPassword: async () => ({}),
  });
  setAccountsForTests({
    getByAuthUserId: async (id) => [...customers.values()].find((c) => c.auth_user_id === id) ?? null,
    create: async (slug, name) => {
      customers.set(slug, { slug, name, auth_user_id: null, must_change_password: false, archived_at: null });
      return customers.get(slug);
    },
    getAccess: async (slug) => {
      const c = customers.get(slug);
      return { hasAccess: !!c?.auth_user_id, authUserId: c?.auth_user_id ?? null, mustChangePassword: !!c?.must_change_password };
    },
    link: async (slug, id) => void Object.assign(customers.get(slug), { auth_user_id: id, must_change_password: true }),
    setMustChange: async (slug, value) => void (customers.get(slug).must_change_password = value),
  });
  t.after(() => {
    setOnboardingForTests(null);
    setAdminForTests(null);
  });
  return w;
}

// A paid registration turned into a client who has set their password and signed in.
async function newClient(t) {
  const w = await world(t);
  await w.call('POST', '/api/registrations', VALID);
  const coach = await w.signIn('coach@example.com');
  await w.call('POST', '/api/registrations/1/paid', null, coach);
  w.emails.length = 0;
  const added = await w.call('POST', '/api/registrations/1/client', null, coach);
  const invite = w.emails.at(-1);
  const slug = added.body.registration.clientSlug;
  w.customers.get(slug).must_change_password = false;
  const client = await w.signIn('ana@example.com');
  w.emails.length = 0;
  return { w, coach, client, slug, added, invite };
}

const send = (w, cookie, extra = {}) => w.call('POST', '/api/onboarding', { answers: ANSWERS, consent: true, lang: 'es', ...extra }, cookie);

test('adding a paid client creates access, asks for the form and emails a temporary password', async (t) => {
  const { w, coach, slug, added, invite } = await newClient(t);
  assert.equal(added.body.emailSent, true);
  assert.equal(invite.to, 'ana@example.com');
  assert.match(invite.text, /Contraseña provisional: Lv[A-Za-z0-9]{11}\n/);
  assert.match(invite.text, /https:\/\/app\.test\/#\/login/);
  assert.ok(w.onboarding.has(slug));
  const again = await w.call('POST', '/api/registrations/1/client', null, coach);
  assert.equal(again.body.error, 'already_added');
  assert.equal(w.customers.size, 1);
});

test('an unpaid registration cannot be added', async (t) => {
  const w = await world(t);
  await w.call('POST', '/api/registrations', VALID);
  const coach = await w.signIn('coach@example.com');
  assert.equal((await w.call('POST', '/api/registrations/1/client', null, coach)).body.error, 'not_paid');
});

test('nothing else is reachable until the form is sent', async (t) => {
  const { w, client, slug } = await newClient(t);
  assert.equal((await w.call('GET', '/api/session', null, client)).body.onboardingRequired, true);
  const blocked = await w.call('GET', `/api/customers/${slug}`, null, client);
  assert.deepEqual([blocked.status, blocked.body.error], [403, 'onboarding_required']);
  assert.equal((await w.call('GET', '/api/chat/history', null, client)).status, 403);
  const info = await w.call('GET', '/api/onboarding', null, client);
  assert.equal(info.body.known.gender, 'female');
  assert.ok(info.body.known.age >= 18);
});

test('missing answers and consent are rejected', async (t) => {
  const { w, client, slug } = await newClient(t);
  const res = await send(w, client, { answers: { ...ANSWERS, weight: 900, level: '' }, consent: false });
  assert.equal(res.status, 422);
  assert.deepEqual(Object.keys(res.body.fields).sort(), ['consent', 'level', 'weight']);
  assert.equal(w.onboarding.get(slug).completed_at, null);
});

test('the form is saved once, the coach is told without any answer, and only the coach reads it', async (t) => {
  const { w, coach, client, slug } = await newClient(t);
  const res = await send(w, client, { answers: { ...ANSWERS, heart: true, height: '165,5' } });
  assert.deepEqual(res.body, { ok: true, parqFlag: true });
  assert.equal((await send(w, client)).status, 409);
  assert.equal(w.emails.length, 1);
  assert.equal(w.emails[0].to, 'coach@example.com');
  assert.match(w.emails[0].text, new RegExp(`#/customers/${slug}`));
  assert.doesNotMatch(JSON.stringify(w.emails), /secret-answer|165/);
  assert.equal((await w.call('GET', '/api/session', null, client)).body.onboardingRequired, false);

  const path = `/api/customers/${slug}/onboarding`;
  assert.equal((await w.call('GET', path, null, client)).status, 403);
  const read = await w.call('GET', path, null, coach);
  assert.equal(read.body.answers.height, 165.5);
  assert.equal(read.body.answers.gender, 'female');
  const noted = await w.call('PUT', `${path}/notes`, { notes: 'Empezar suave' }, coach);
  assert.equal(noted.body.coachNotes, 'Empezar suave');
  assert.equal((await w.call('DELETE', path, null, coach)).body.status, 'none');
});

test('a failed coach email still saves the form', async (t) => {
  const { w, client, slug } = await newClient(t);
  w.failEmail = true;
  assert.equal((await send(w, client)).status, 200);
  assert.ok(w.onboarding.get(slug).completed_at);
});

test('activity details are required only for someone who already exercises', () => {
  const without = { ...ANSWERS, currentDays: '', currentMinutes: '', currentTypes: '' };
  assert.deepEqual(validateOnboarding(without).fields, {});
  assert.deepEqual(Object.keys(validateOnboarding({ ...without, regular: true }).fields), ['currentDays', 'currentMinutes', 'currentTypes']);
});

test('a new password can be sent only until the client sets their own', async (t) => {
  const { w, coach, slug, invite } = await newClient(t);
  const resend = () => w.call('POST', '/api/registrations/1/resend', null, coach);
  assert.equal((await resend()).body.error, 'already_active');
  assert.equal(w.emails.length, 0);
  w.customers.get(slug).must_change_password = true;
  assert.equal((await resend()).body.emailSent, true);
  const password = (text) => text.match(/Contraseña provisional: (\S+)/)[1];
  assert.notEqual(password(w.emails.at(-1).text), password(invite.text));
});
