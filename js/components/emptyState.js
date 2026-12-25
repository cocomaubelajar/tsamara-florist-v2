// ============================================================
// EMPTY STATE — Placeholder saat data kosong
// ============================================================

import { renderIcon } from './icon.js';
import { escapeHtml } from '../core/utils.js';

/**
 * @param {{icon?:string, title:string, description?:string}} opts
 */
export function emptyState({ icon = 'info', title, description = '' }) {
  return `
    <div class="empty-state">
      <span class="icon-slot icon-xl">${renderIcon(icon, { size: 48 })}</span>
      <div class="empty-state-title">${escapeHtml(title)}</div>
      ${description ? `<div class="empty-state-desc">${escapeHtml(description)}</div>` : ''}
    </div>
  `;
}