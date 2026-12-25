// ============================================================
// BADGE — Status badge kecil
// ============================================================

import { escapeHtml } from '../core/utils.js';

/**
 * Render badge HTML.
 * @param {string} text
 * @param {'success'|'warning'|'danger'|'info'|'neutral'} kind
 */
export function badge(text, kind = 'neutral') {
  return `<span class="badge badge-${kind}">${escapeHtml(text)}</span>`;
}