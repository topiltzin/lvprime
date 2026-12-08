import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, VALID } from './registrations-world.js';
import { setAdminForTests } from '../../server/auth.js';
import { setRemoveAllAttachmentsForTests } from '../../server/lib/attachments.js';
import { CustomerNotFoundError, setAccountsForTests } from '../../server/lib/customer-data.js';

// One client "ana" with sign-in, added from a registration.
async function world(t) {
  const w = await setup(t);
  const customers = new Map([['ana', { slug: 'ana', name: 'Ana López', auth_user_id: 'user-ana', must_change_password: true, archived_at: null }]]);
  const users = new Map([['user-ana', 'ana@example.com'], ['user-eva', 'eva@example.com']]);
  const files = new Set(['ana']);
  Object.assign(w, { customers, users, files });
  const must = (slug) => {
    if (!customers.has(slug)) throw new CustomerNotFoundError(slug);
    return customers.get(slug);
  };
  setAccountsForTests({
    getByAuthUserId: async (id) => [...customers.values()].find((c) => c.auth_user_id === id) ?? null,
    getAccess: async (slug) => ({ hasAccess: true, authUserId: must(slug).auth_user_id, mustChangePassword: must(slug).must_change_password }),
    getName: async (slug) => must(slug).name,
    rename: async (slug, name) => void (must(slug).name = name),
    purge: async (slug) => void customers.delete(slug),
    setMustChange: async (slug, value) => void (must(slug).must_change_password = value),
  });
  setAdminForTests({
    getEmail: async (id) => ({ email: users.get(id) ?? null }),
    setEmail: async (id, email) => {
      if ([...users.values()].includes(email)) return { error: 'email_taken' };
      users.set(id, email);
      return {};
    },
    setPassword: async () => ({}),
    deleteUser: async (id) => (users.delete(id) ? {} : { error: { status: 404 } }),
  });
  setRemoveAllAttachmentsForTests(async (slug) => void files.delete(slug));
  t.after(() => {
    setAdminForTests(null);
    setRemoveAllAttachmentsForTests(null);
  });
  await w.call('POST', '/api/registrations', VALID);
  Object.assign(w.rows.get(1), { status: 'paid', client_slug: 'ana' });
  w.coach = await w.signIn('coach@example.com');
  w.emails.length = 0;
  return w;
}

test('the client cannot edit or delete, and their registration is not editable', async (t) => {
  const w = await world(t);
  const client = await w.signIn('ana@example.com');
  assert.equal((await w.call('PATCH', '/api/customers/ana', { name: 'X' }, client)).status, 403);
  assert.equal((await w.call('DELETE', '/api/customers/ana', { confirm: 'Ana López' }, client)).status, 403);
  assert.equal((await w.call('PATCH', '/api/registrations/1', { name: 'X' }, w.coach)).status, 404);
  assert.equal(w.customers.size, 1);
});

test('name and sign-in email are corrected, and access is resent to the new address', async (t) => {
  const w = await world(t);
  const res = await w.call('PATCH', '/api/customers/ana', { name: 'Ana Pérez', email: 'Ana.Perez@example.com' }, w.coach);
  assert.equal(res.status, 200);
  assert.equal(w.customers.get('ana').name, 'Ana Pérez');
  assert.equal(w.users.get('user-ana'), 'ana.perez@example.com');
  assert.equal(w.emails.length, 0);
  assert.equal(w.rows.get(1).email, 'ana@example.com'); // what the client typed stays
  await w.call('POST', '/api/registrations/1/resend', null, w.coach);
  assert.equal(w.emails.at(-1).to, 'ana.perez@example.com');
});

test('a taken or malformed email changes nothing', async (t) => {
  const w = await world(t);
  const taken = await w.call('PATCH', '/api/customers/ana', { name: 'Other', email: 'eva@example.com' }, w.coach);
  assert.deepEqual([taken.status, taken.body.error], [409, 'email_taken']);
  assert.equal((await w.call('PATCH', '/api/customers/ana', { name: 'Other', email: 'nope' }, w.coach)).status, 422);
  assert.equal(w.customers.get('ana').name, 'Ana López');
});

test('deleting needs the name and removes the client, sign-in, files and registration', async (t) => {
  const w = await world(t);
  assert.equal((await w.call('DELETE', '/api/customers/ana', { confirm: 'Ana' }, w.coach)).status, 422);
  assert.equal(w.customers.size, 1);
  const res = await w.call('DELETE', '/api/customers/ana', { confirm: ' ana lópez ' }, w.coach);
  assert.equal(res.status, 200);
  assert.deepEqual([w.customers.size, w.users.has('user-ana'), w.files.size, w.rows.size], [0, false, 0, 0]);
  assert.equal((await w.call('DELETE', '/api/customers/ana', { confirm: 'Ana López' }, w.coach)).status, 404);
});

test('a deletion that stopped after the sign-in was removed can be run again', async (t) => {
  const w = await world(t);
  w.users.delete('user-ana');
  assert.equal((await w.call('DELETE', '/api/customers/ana', { confirm: 'Ana López' }, w.coach)).status, 200);
  assert.equal(w.customers.size, 0);
});
