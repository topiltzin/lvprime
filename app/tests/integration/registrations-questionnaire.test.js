import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, VALID } from './registrations-world.js';
import { LIFESTYLE, PARQ } from '../../src/lib/questionnaire.js';

const parq = Object.fromEntries(PARQ.map((q) => [q.id, false]));
const lifestyle = Object.fromEntries(LIFESTYLE.map((q) => [q.id, q.type === 'scale' ? 3 : q.type === 'choice' ? 'na' : 'secret-answer']));

async function paidWorld(t) {
  const w = await setup(t);
  await w.call('POST', '/api/registrations', VALID);
  const coach = await w.signIn('coach@example.com');
  w.emails.length = 0;
  const paid = () => w.call('POST', '/api/registrations/1/paid', null, coach);
  await paid();
  const token = () => decodeURIComponent(w.emails.findLast((e) => e.text.includes('#/cuestionario/')).text.match(/#\/cuestionario\/(\S+)/)[1]);
  return { w, coach, paid, token };
}

const submit = (w, token, extra = {}) => w.call('POST', '/api/questionnaire', { token, parq, lifestyle, consent: true, ...extra });

test('marking paid twice sends one link', async (t) => {
  const { w, paid } = await paidWorld(t);
  await paid();
  assert.equal(w.emails.length, 1);
  assert.equal(w.rows.get(1).status, 'paid');
});

test('a sent questionnaire is stored once, flagged, and never emailed', async (t) => {
  const { w, coach, token } = await paidWorld(t);
  const link = token();
  assert.equal((await w.call('POST', '/api/questionnaire/open', { token: link })).body.firstName, 'Ana');
  assert.equal((await submit(w, link, { consent: false })).status, 422);
  assert.equal((await submit(w, link, { parq: {} })).status, 422);

  const res = await submit(w, link, { parq: { ...parq, heart: true } });
  assert.deepEqual(res.body, { ok: true, parqFlag: true });
  assert.equal(w.rows.get(1).status, 'completed');
  assert.equal((await submit(w, link)).status, 410);
  assert.ok(w.emails.every((e) => !`${e.text}${e.html}`.includes('secret-answer')));
  assert.match(w.emails.at(-1).text, /Revisar PAR-Q/);

  const list = await w.call('GET', '/api/registrations', null, coach);
  assert.equal(list.body.registrations[0].parqFlag, true);
  assert.ok(!JSON.stringify(list.body).includes('secret-answer'));
  const one = await w.call('GET', '/api/registrations/1', null, coach);
  assert.equal(one.body.registration.lifestyle.goal, 'secret-answer');
  assert.equal((await w.call('POST', '/api/registrations/1/resend', null, coach)).status, 409);
});

test('tampered, expired and revoked links answer 410', async (t) => {
  const { w, coach, token } = await paidWorld(t);
  const link = token();
  const open = async (value) => (await w.call('POST', '/api/questionnaire/open', { token: value })).status;
  assert.equal(await open(`${link.slice(0, -1)}${link.endsWith('A') ? 'B' : 'A'}`), 410);
  assert.equal(await open('nonsense'), 410);

  const expiry = w.rows.get(1).link_expires_at;
  w.rows.get(1).link_expires_at = '2000-01-01T00:00:00Z';
  assert.equal(await open(link), 410);
  w.rows.get(1).link_expires_at = expiry;
  assert.equal(await open(link), 200);

  await w.call('POST', '/api/registrations/1/revoke', null, coach);
  assert.equal(await open(link), 410);
  await w.call('POST', '/api/registrations/1/resend', null, coach);
  assert.equal(await open(link), 410);
  assert.equal(await open(token()), 200);
});
