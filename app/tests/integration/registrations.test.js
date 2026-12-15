import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, VALID } from './registrations-world.js';

test('a valid registration is saved and emails the client and the coach', async (t) => {
  const w = await setup(t);
  const res = await w.call('POST', '/api/registrations', { ...VALID, price_eur: 1 });
  assert.deepEqual(res.body, { ok: true, emailSent: true });
  const row = w.rows.get(1);
  assert.equal(row.price_eur, 87);
  assert.equal(row.phone, '+37255555555');
  assert.equal(w.emails.length, 2);
  assert.equal(w.emails[0].to, 'ana@example.com');
  assert.match(w.emails[0].text, /EE00 0000/);
  assert.match(w.emails[0].text, /LVP-0001/);
  assert.equal(w.emails[1].to, 'coach@example.com');
  assert.match(w.emails[1].text, /Correo: ana@example\.com/);
});

test('under-18s, bad fields and a missing privacy tick are rejected', async (t) => {
  const w = await setup(t);
  const young = new Date().getFullYear() - 10;
  const res = await w.call('POST', '/api/registrations', { ...VALID, birthDate: `${young}-01-01`, phone: '555', privacyAccepted: false });
  assert.equal(res.status, 422);
  assert.deepEqual(res.body.fields, { birthDate: 'underage', phone: 'invalid', privacyAccepted: 'invalid' });
  assert.equal(w.rows.size, 0);
});

test('registering again only changes the plan and never duplicates or swaps the phone', async (t) => {
  const w = await setup(t);
  await w.call('POST', '/api/registrations', VALID);
  await w.call('POST', '/api/registrations', VALID); // within the cooldown: no new email
  assert.equal(w.emails.length, 2);
  w.rows.get(1).payment_email_at = '2000-01-01T00:00:00Z';
  await w.call('POST', '/api/registrations', { ...VALID, planId: 'essential', phone: '+34999999999', name: 'Other' });
  assert.equal(w.rows.size, 1);
  assert.deepEqual([w.rows.get(1).plan_id, w.rows.get(1).price_eur, w.rows.get(1).phone, w.rows.get(1).name], ['essential', 38, '+37255555555', 'Ana López']);
  assert.match(w.emails.at(-1).text, /38 €/);
  // The coach hears about the repeat, but not about the one inside the cooldown.
  const notices = w.emails.filter((e) => e.to === 'coach@example.com');
  assert.equal(notices.length, 2);
  assert.match(notices[1].subject, /^Registro repetido: Ana López/);
});

test('the honeypot saves nothing and the hourly cap answers 429', async (t) => {
  const w = await setup(t);
  await w.call('POST', '/api/registrations', { ...VALID, website: 'spam' });
  assert.equal(w.rows.size, 0);
  for (let i = 0; i < 20; i++) await w.call('POST', '/api/registrations', { ...VALID, email: `p${i}@example.com` });
  const res = await w.call('POST', '/api/registrations', { ...VALID, email: 'late@example.com' });
  assert.equal(res.status, 429);
});

test('a failed email keeps the registration and is flagged to the coach', async (t) => {
  const w = await setup(t);
  w.failEmail = true;
  const res = await w.call('POST', '/api/registrations', VALID);
  assert.deepEqual(res.body, { ok: true, emailSent: false });
  const coach = await w.signIn('coach@example.com');
  const list = await w.call('GET', '/api/registrations', null, coach);
  assert.equal(list.body.registrations[0].emailFailed, true);
});

test('missing payment details send nothing to the client', async (t) => {
  const w = await setup(t);
  delete process.env.PAYMENT_IBAN;
  const res = await w.call('POST', '/api/registrations', VALID);
  assert.equal(res.body.emailSent, false);
  assert.ok(!w.emails.some((e) => e.to === VALID.email));
});

test('registrations are coach only, and the coach can resend and delete', async (t) => {
  const w = await setup(t);
  await w.call('POST', '/api/registrations', VALID);
  assert.equal((await w.call('GET', '/api/registrations')).status, 401);
  const client = await w.signIn('ana@example.com');
  assert.equal((await w.call('GET', '/api/registrations', null, client)).status, 403);
  assert.equal((await w.call('DELETE', '/api/registrations/1', null, client)).status, 403);

  const coach = await w.signIn('coach@example.com');
  const resent = await w.call('POST', '/api/registrations/1/resend', null, coach);
  assert.equal(resent.body.emailSent, true);
  assert.match(resent.body.registration.whatsappUrl, /^https:\/\/wa\.me\/37255555555\?text=/);
  assert.equal((await w.call('DELETE', '/api/registrations/1', null, coach)).status, 200);
  assert.equal((await w.call('GET', '/api/registrations/1', null, coach)).status, 404);
});

test('marking paid sends nothing: access comes when the client is added', async (t) => {
  const w = await setup(t);
  await w.call('POST', '/api/registrations', VALID);
  const coach = await w.signIn('coach@example.com');
  w.emails.length = 0;
  const res = await w.call('POST', '/api/registrations/1/paid', null, coach);
  assert.equal(res.body.registration.status, 'paid');
  assert.equal(res.body.registration.emailFailed, false);
  assert.equal(w.emails.length, 0);
});
