import { getPlan } from '../../src/lib/plans.js';

// Message texts for plan registrations (specs/019 contracts/api.md "Emails"). Pure
// functions returning { subject, text, html }. Client messages follow the client's
// language; the coach's notices are in Spanish. No health answers appear anywhere here.

export const concept = (id) => `LVP-${String(id).padStart(4, '0')}`;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// One plain-text body; the HTML version is the same lines, escaped, with links clickable.
function message(subject, lines) {
  const text = lines.join('\n');
  const html = `<p>${escapeHtml(text).replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}">${url}</a>`).replace(/\n/g, '<br>')}</p>`;
  return { subject, text, html };
}

const firstName = (name) => name.trim().split(/\s+/)[0];

export function paymentEmail(row, config) {
  const plan = getPlan(row.plan_id).name[row.lang];
  const es = row.lang === 'es';
  return message(es ? 'Tu registro en LvPrime: datos para el pago' : 'Your LvPrime registration: payment details', [
    es ? `Hola ${firstName(row.name)},` : `Hi ${firstName(row.name)},`,
    '',
    es ? 'Gracias por registrarte. Para activar tu plan, haz una transferencia con estos datos:' : 'Thank you for registering. To activate your plan, send a bank transfer with these details:',
    '',
    `Plan: ${plan}`,
    `${es ? 'Importe' : 'Amount'}: ${row.price_eur} €`,
    `${es ? 'Titular' : 'Account holder'}: ${config.holder}`,
    `IBAN: ${config.iban}`,
    `${es ? 'Concepto' : 'Reference'}: ${concept(row.id)}`,
    '',
    es ? 'Cuando reciba el pago te enviaré el enlace al cuestionario de salud.' : 'Once the payment arrives I will send you the link to the health questionnaire.',
    es ? `Dudas: ${config.email} · WhatsApp ${config.whatsapp}` : `Questions: ${config.email} · WhatsApp ${config.whatsapp}`,
  ]);
}

export function questionnaireEmail(row, link) {
  const es = row.lang === 'es';
  const date = new Date(row.link_expires_at).toISOString().slice(0, 10);
  return message(es ? 'Pago recibido: completa tu cuestionario' : 'Payment received: fill in your questionnaire', [
    es ? `Hola ${firstName(row.name)},` : `Hi ${firstName(row.name)},`,
    '',
    es ? 'He recibido tu pago. Antes de preparar tu programa necesito que completes el PAR-Q y el cuestionario de salud y estilo de vida:' : 'I have received your payment. Before I prepare your program, please fill in the PAR-Q and the health and lifestyle questionnaire:',
    '',
    link,
    '',
    es ? `El enlace es personal y vence el ${date}.` : `The link is personal and expires on ${date}.`,
  ]);
}

export function newRegistrationNotice(row, registrationsUrl) {
  return message(`Nuevo registro: ${row.name}`, [
    `${row.name} se ha registrado en el plan ${getPlan(row.plan_id).name.es} (${row.price_eur} €).`,
    `Concepto esperado: ${concept(row.id)}`,
    '',
    registrationsUrl,
  ]);
}

export function questionnaireDoneNotice(row, registrationsUrl) {
  return message(`Cuestionario completado: ${row.name}`, [
    `${row.name} ha completado el cuestionario.`,
    ...(row.parq_flag ? ['Revisar PAR-Q antes de empezar.'] : []),
    '',
    registrationsUrl,
  ]);
}
