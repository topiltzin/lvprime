import { deleteClient, updateClient } from '../api-client.js';
import { element, formField } from './form-field.js';
import { showToast } from './toast.js';
import { t } from '../lib/i18n.js';

// Coach only (specs/021): correct a client's name or sign-in email, or delete them.
export function renderClientAdminCard(data, { onSaved, onDeleted }) {
  const { slug, displayName, access } = data;
  const card = element('details', 'card onboarding-card');
  card.appendChild(element('summary', '', t('admin.title')));
  const body = element('div', 'onboarding-card__body');

  const input = (type, value) => Object.assign(document.createElement('input'), { type, value, autocomplete: 'off' });
  const form = element('form', 'feedback-form public-form');
  form.noValidate = true;
  const name = formField('admin-name', t('admin.name'), input('text', displayName));
  const email = access?.email ? formField('admin-email', t('admin.email'), input('email', access.email)) : null;
  const formError = element('p', 'field-error');
  formError.setAttribute('role', 'alert');
  const save = element('button', 'home-button', t('admin.save'));
  save.type = 'submit';
  form.append(name.wrap, ...(email ? [email.wrap] : []), formError, save);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.textContent = '';
    save.disabled = true;
    try {
      await updateClient(slug, { name: name.control.value, email: email?.control.value });
      showToast(t('admin.saved'), 6000);
      await onSaved();
    } catch (err) {
      const code = err.body?.error;
      formError.textContent = t(code === 'email_taken' ? 'reg.error.email_taken' : code === 'validation_failed' ? 'admin.invalid' : 'reg.actionFailed');
      save.disabled = false;
    }
  });

  // Typing the name is the confirmation: no browser confirm().
  const danger = element('form', 'feedback-form public-form');
  danger.noValidate = true;
  const confirm = formField('admin-confirm', t('admin.typeName', { name: displayName }), input('text', ''));
  const remove = element('button', 'home-button home-button--danger home-button--quiet', t('admin.delete'));
  remove.type = 'submit';
  remove.disabled = true;
  const matches = () => confirm.control.value.trim().toLocaleLowerCase() === displayName.trim().toLocaleLowerCase();
  confirm.control.addEventListener('input', () => { remove.disabled = !matches(); });
  const dangerError = element('p', 'field-error');
  dangerError.setAttribute('role', 'alert');
  danger.append(
    element('h3', '', t('admin.deleteTitle')),
    element('p', '', t('admin.deleteWarning', { name: displayName, email: access?.email ? `(${access.email})` : '' })),
    confirm.wrap,
    dangerError,
    remove,
  );
  danger.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!matches()) return;
    remove.disabled = true;
    try {
      await deleteClient(slug, confirm.control.value);
      showToast(t('admin.deleted'));
      onDeleted();
    } catch {
      dangerError.textContent = t('admin.deleteFailed');
      remove.disabled = false;
    }
  });

  body.append(form, danger);
  card.appendChild(body);
  return card;
}
