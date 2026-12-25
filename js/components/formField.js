// ============================================================
// FORM FIELD — Wrapper label + input + error message
// ============================================================

import { escapeHtml } from '../core/utils.js';

/**
 * Render form field.
 * @param {object} opts
 * @param {string} opts.id
 * @param {string} opts.label
 * @param {string} opts.type - text/number/password/email/tel/date/search
 * @param {string} opts.value
 * @param {string} opts.placeholder
 * @param {boolean} opts.required
 * @param {string} opts.error - pesan error (opsional, jika ada field punya class has-error)
 * @param {string} opts.helper - teks bantuan kecil
 */
export function formField({
  id, label, type = 'text', value = '', placeholder = '',
  required = false, error = '', helper = '', inputmode = '', step = ''
}) {
  const cls = error ? 'form-field has-error' : 'form-field';
  const attrs = [
    `id="${escapeHtml(id)}"`,
    `type="${escapeHtml(type)}"`,
    `value="${escapeHtml(value)}"`,
    placeholder ? `placeholder="${escapeHtml(placeholder)}"` : '',
    required ? 'required' : '',
    inputmode ? `inputmode="${escapeHtml(inputmode)}"` : '',
    step ? `step="${escapeHtml(step)}"` : ''
  ].filter(Boolean).join(' ');

  return `
    <div class="${cls}">
      <label for="${escapeHtml(id)}">${escapeHtml(label)}</label>
      <input ${attrs}>
      ${helper ? `<div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">${escapeHtml(helper)}</div>` : ''}
      ${error ? `<div class="form-field-error">${escapeHtml(error)}</div>` : ''}
    </div>
  `;
}