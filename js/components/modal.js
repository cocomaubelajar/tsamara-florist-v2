// ============================================================
// MODAL — Modal generik
// ============================================================

import { escapeHtml } from '../core/utils.js';

/**
 * Buka modal.
 * @param {object} opts
 * @param {string} opts.title
 * @param {string} opts.content - HTML string
 * @param {Array<{label:string, variant?:string, onClick?:Function, closeOnClick?:boolean}>} opts.actions
 * @param {Function} opts.onClose
 * @param {boolean} opts.dismissible - default true
 * @returns {HTMLElement} modal root element (untuk wire event tambahan)
 */
export function openModal({ title, content, actions = [], onClose, dismissible = true }) {
  const root = document.getElementById('modalRoot');
  if (!root) return null;

  const el = document.createElement('div');
  el.className = 'modal-root is-open';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');

  const actionsHtml = actions.length
    ? actions.map((a, i) =>
        `<button type="button" class="btn btn-${a.variant || 'primary'}" data-action-idx="${i}">${escapeHtml(a.label)}</button>`
      ).join('')
    : '';

  el.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-content">
      <div class="sheet-handle"></div>
      <div class="modal-header">
        <h3 class="modal-title">${escapeHtml(title || '')}</h3>
        ${dismissible ? '<button type="button" class="modal-close" aria-label="Tutup">×</button>' : ''}
      </div>
      <div class="modal-body">${content || ''}</div>
      ${actionsHtml ? `<div class="modal-footer">${actionsHtml}</div>` : ''}
    </div>
  `;

  root.appendChild(el);

  let closed = false;
  const closeFn = () => {
    if (closed) return;
    closed = true;
    el.remove();
    if (onClose) try { onClose(); } catch (e) { console.error(e); }
  };

  el.querySelector('.modal-close')?.addEventListener('click', closeFn);
  el.querySelector('.modal-backdrop')?.addEventListener('click', () => {
    if (dismissible) closeFn();
  });

  actions.forEach((a, i) => {
    el.querySelector(`[data-action-idx="${i}"]`)?.addEventListener('click', () => {
      if (a.closeOnClick !== false) closeFn();
      if (a.onClick) try { a.onClick(); } catch (e) { console.error(e); }
    });
  });

  return el;
}

/** Tutup semua modal yang terbuka */
export function closeModal() {
  const root = document.getElementById('modalRoot');
  if (!root) return;
  root.querySelectorAll('.modal-root').forEach(el => el.remove());
}

/** Cek ada modal terbuka */
export function isModalOpen() {
  const root = document.getElementById('modalRoot');
  return root && root.querySelector('.modal-root') !== null;
}