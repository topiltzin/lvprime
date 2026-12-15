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

export function invitationEmail(row, password, loginUrl) {
  const es = row.lang === 'es';
  return message(es ? 'Tu usuario de LvPrime ya está listo' : 'Your LvPrime account is ready', [
    es ? `Hola ${firstName(row.name)},` : `Hi ${firstName(row.name)},`,
    '',
    // Only a registration marked as paid carries paid_at.
    row.paid_at
      ? es ? 'He recibido tu pago y tu usuario ya está listo.' : 'I have received your payment and your account is ready.'
      : es ? 'Tu usuario ya está listo.' : 'Your account is ready.',
    '',
    `${es ? 'Usuario' : 'User'}: ${row.email}`,
    `${es ? 'Contraseña provisional' : 'Temporary password'}: ${password}`,
    `${es ? 'Entra aquí' : 'Sign in here'}: ${loginUrl}`,
    '',
    es ? 'Al entrar, cambia la contraseña provisional por una tuya. Después completa tu PAR-Q y tu cuestionario inicial.' : 'When you sign in, replace the temporary password with your own. Then fill in your PAR-Q and initial questionnaire.',
  ]);
}

export function newRegistrationNotice(row, registrationsUrl, { repeat = false } = {}) {
  const plan = `${getPlan(row.plan_id).name.es} (${row.price_eur} €)`;
  return message(repeat ? `Registro repetido: ${row.name}` : `Nuevo registro: ${row.name}`, [
    repeat ? `${row.name} ya tenía un registro pendiente y ha vuelto a registrarse en el plan ${plan}.` : `${row.name} se ha registrado en el plan ${plan}.`,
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
