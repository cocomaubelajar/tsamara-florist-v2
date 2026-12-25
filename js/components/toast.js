// ============================================================
// TOAST — Notifikasi ringan
// ============================================================

import { renderIcon } from './icon.js';
import { escapeHtml } from '../core/utils.js';

const ICON_FOR = {
  success: 'check-circle',
  error: 'alert-circle',
  warning: 'alert-triangle',
  info: 'info'
};

export function toast(message, type = 'info', duration = 2800) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const el = document.createElement('div');
  el.className = `toast is-${type}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `
    <span class="icon-slot">${renderIcon(ICON_FOR[type] || 'info', { size: 18 })}</span>
    <span>${escapeHtml(message)}</span>
  `;
  container.appendChild(el);

  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 200);
  }, duration);
}

export const toastSuccess = (m, d) => toast(m, 'success', d);
export const toastError = (m, d) => toast(m, 'error', d || 4000);
export const toastWarning = (m, d) => toast(m, 'warning', d);
export const toastInfo = (m, d) => toast(m, 'info', d);