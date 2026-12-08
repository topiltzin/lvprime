// One labelled form control with its error underneath, for the public forms.
// `control` is the input, select or textarea; the returned setError marks it invalid.
export function formField(name, labelText, control) {
  const wrap = document.createElement('div');
  wrap.className = 'public-field';
  const id = `field-${name.replace(/\W/g, '-')}`;
  control.id = id;
  control.name = name;

  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = labelText;

  const error = document.createElement('p');
  error.className = 'field-error';
  error.id = `${id}-error`;
  error.setAttribute('aria-live', 'polite');
  control.setAttribute('aria-describedby', error.id);

  wrap.append(label, control, error);
  const setError = (message) => {
    error.textContent = message || '';
    control.toggleAttribute('aria-invalid', !!message);
  };
  return { wrap, control, setError };
}

/** A <select> from [value, label] pairs, with an empty first choice. */
export function select(placeholder, options) {
  const el = document.createElement('select');
  for (const [value, label] of [['', placeholder], ...options]) el.add(new Option(label, value));
  return el;
}

export function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
