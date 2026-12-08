import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './registrations-world.js';
import { setAdminForTests } from '../../server/auth.js';
import { setAccountsForTests } from '../../server/lib/customer-data.js';

test('creating or resetting access by hand emails the user, password and sign-in link', async (t) => {
  const w = await setup(t);
  let linked = false;
  setAccountsForTests({
    getByAuthUserId: async () => null,
    getName: async () => 'Eva Ruiz',
    getAccess: async () => ({ hasAccess: linked, authUserId: linked ? 'user-eva' : null, mustChangePassword: linked }),
    link: async () => void (linked = true),
    setMustChange: async () => {},
  });
  setAdminForTests({
    createUser: async (email) => ({ user: { id: 'user-eva', email } }),
    setPassword: async () => ({}),
    getEmail: async () => ({ email: 'eva@example.com' }),
  });
  t.after(() => setAdminForTests(null));
  const coach = await w.signIn('coach@example.com');

  const created = await w.call('POST', '/api/customers/eva-ruiz/access', { email: 'eva@example.com', defaultPassword: 'Temporal-123' }, coach);
  assert.equal(created.body.emailSent, true);
  const reset = await w.call('POST', '/api/customers/eva-ruiz/access/reset', { defaultPassword: 'Otra-45678' }, coach);
  assert.equal(reset.body.emailSent, true);

  assert.deepEqual(w.emails.map((e) => e.to), ['eva@example.com', 'eva@example.com']);
  assert.match(w.emails[0].text, /Contraseña provisional: Temporal-123/);
  assert.match(w.emails[1].text, /Contraseña provisional: Otra-45678/);
  assert.match(w.emails[0].text, /https:\/\/app\.test\/#\/login/);
  assert.doesNotMatch(w.emails[0].text, /pago/); // no payment was recorded here

  w.failEmail = true;
  const failed = await w.call('POST', '/api/customers/eva-ruiz/access/reset', { defaultPassword: 'Mas-456789' }, coach);
  assert.deepEqual([failed.status, failed.body.emailSent], [200, false]);
});
