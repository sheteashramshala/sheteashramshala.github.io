// Form inputs built from the field list in fields.js. Shared by the staff
// form and the public online admission form (forms/apply.html).
import { MESSAGES } from './validate.js?v=20261208215626';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function inputFor(f, value) {
  const req = f.required ? 'required' : '';
  const v = value ?? (f.default !== undefined && f.type !== 'checkbox' ? f.default : '');
  switch (f.type) {
    case 'select':
      return `<select name="${f.key}" ${req}><option value="">— निवडा —</option>${f.options.map(([o, l]) =>
        `<option value="${esc(o)}" ${String(o) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    case 'textarea': return `<textarea name="${f.key}" rows="2" ${req}>${esc(v)}</textarea>`;
    case 'checkbox': {
      const checked = value === undefined || value === null ? f.default : value;
      return `<input type="checkbox" name="${f.key}" ${checked ? 'checked' : ''}>`;
    }
    case 'date': return `<input type="date" name="${f.key}" value="${esc(v)}" ${req}>`;
    case 'number': return `<input type="number" min="0" step="1" name="${f.key}" value="${esc(v)}" ${req}>`;
    case 'tel': return `<input type="tel" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" title="${MESSAGES.mobile}" name="${f.key}" value="${esc(v)}" ${req}>`;
    case 'aadhaar': return `<input type="text" inputmode="numeric" maxlength="14" pattern="[0-9 ]{12,14}" title="१२ अंकी आधार क्रमांक / 12-digit Aadhaar" name="${f.key}" value="${esc(v)}" autocomplete="off" ${req}>`;
    default: return `<input type="text" name="${f.key}" value="${esc(v)}" ${req}>`;
  }
}
