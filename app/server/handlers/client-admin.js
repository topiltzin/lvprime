import { deleteAuthUser, getAuthUserEmail, setAuthEmail } from '../auth.js';
import { readJsonBodyOr422, sendJson } from '../http.js';
import { removeAllAttachments } from '../lib/attachments.js';
import { getCustomerAccess, getCustomerName, purgeCustomer, renameCustomer } from '../lib/customer-data.js';
import { removeRegistrationsFor } from '../lib/registrations.js';

// The coach corrects or deletes a client (specs/021). Only what the coach creates is
// editable (name and sign-in email); what the client filled in can only be deleted.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const invalid = (res, fields) => sendJson(res, 422, { error: 'validation_failed', fields });

async function signInEmail(authUserId) {
  if (!authUserId) return null;
  const found = await getAuthUserEmail(authUserId);
  return found.email?.toLowerCase() ?? null;
}

export async function handleUpdateClient(req, res, slug) {
  const body = await readJsonBodyOr422(req, res);
  if (body === undefined) return;
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!name || name.length > 255 || /[\r\n\t]/.test(name)) return invalid(res, { name: 'invalid' });
  if (email && (email.length > 254 || !EMAIL_PATTERN.test(email))) return invalid(res, { email: 'invalid' });

  const { authUserId } = await getCustomerAccess(slug); // 404 for an unknown client
  // Email first: it is the change that can be refused.
  if (email && authUserId && email !== (await signInEmail(authUserId))) {
    const changed = await setAuthEmail(authUserId, email);
    if (changed.error === 'email_taken') return sendJson(res, 409, { error: 'email_taken' });
    if (changed.error) {
      console.error('Change email error:', changed.error);
      return sendJson(res, 502, { error: 'auth_unavailable' });
    }
  }
  await renameCustomer(slug, name);
  sendJson(res, 200, { ok: true });
}

export async function handleDeleteClient(req, res, slug) {
  const body = await readJsonBodyOr422(req, res);
  if (body === undefined) return;
  const name = await getCustomerName(slug); // 404 for an unknown client
  const typed = typeof body?.confirm === 'string' ? body.confirm.trim() : '';
  if (typed.toLocaleLowerCase() !== name.trim().toLocaleLowerCase()) return invalid(res, { confirm: 'invalid' });

  const { authUserId } = await getCustomerAccess(slug);
  if (authUserId && authUserId === req.actor?.userId) return sendJson(res, 403, { error: 'forbidden' });
  const email = await signInEmail(authUserId);

  // The client row goes last, so a deletion that fails halfway can be run again.
  await removeAllAttachments(slug);
  await removeRegistrationsFor(slug, email);
  if (authUserId) {
    const removed = await deleteAuthUser(authUserId);
    const gone = removed.error?.status === 404 || /not found/i.test(removed.error?.message || '');
    if (removed.error && !gone) {
      console.error('Delete account error:', removed.error);
      return sendJson(res, 502, { error: 'auth_unavailable' });
    }
  }
  await purgeCustomer(slug);
  sendJson(res, 200, { ok: true });
}
