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
    es ? 'Cuando reciba el pago te enviaré tu acceso a la app, donde completarás tu cuestionario inicial.' : 'Once the payment arrives I will send you access to the app, where you will fill in your initial questionnaire.',
    es ? `Dudas: ${config.email} · WhatsApp ${config.whatsapp}` : `Questions: ${config.email} · WhatsApp ${config.whatsapp}`,
  ]);
}

export function invitationEmail(row, link) {
  const es = row.lang === 'es';
  return message(es ? 'Tu acceso a LvPrime' : 'Your LvPrime access', [
    es ? `Hola ${firstName(row.name)},` : `Hi ${firstName(row.name)},`,
    '',
    es ? 'He recibido tu pago y ya tienes tu cuenta. Crea tu contraseña con este enlace (vence en 7 días):' : 'I have received your payment and your account is ready. Create your password with this link (valid for 7 days):',
    '',
    link,
    '',
    es ? `Después entra con tu correo (${row.email}) y completa tu cuestionario inicial.` : `Then sign in with your email (${row.email}) and fill in your initial questionnaire.`,
    es ? 'Si el enlace venció, usa "¿Olvidaste tu contraseña?" en la pantalla de acceso.' : 'If the link has expired, use "Forgot your password?" on the sign-in screen.',
  ]);
}

export function newRegistrationNotice(row, registrationsUrl) {
  return message(`Nuevo registro: ${row.name}`, [
    `${row.name} se ha registrado en el plan ${getPlan(row.plan_id).name.es} (${row.price_eur} €).`,
    `Correo: ${row.email}`,
    `Concepto esperado: ${concept(row.id)}`,
    '',
    registrationsUrl,
  ]);
}

export function onboardingDoneNotice(name, parqFlag, clientUrl) {
  return message(`Cuestionario inicial completado: ${name}`, [
    `${name} ha completado el cuestionario inicial.`,
    ...(parqFlag ? ['Revisar PAR-Q antes de empezar.'] : []),
    '',
    clientUrl,
  ]);
}
