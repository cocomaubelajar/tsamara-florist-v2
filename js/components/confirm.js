// ============================================================
// CONFIRM — Promise-based confirmation dialog
// ============================================================

import { openModal } from './modal.js';
import { escapeHtml } from '../core/utils.js';

/**
 * Tampilkan dialog konfirmasi.
 * @param {{title?:string, message:string, confirmLabel?:string, cancelLabel?:string, danger?:boolean}} opts
 * @returns {Promise<boolean>} true jika user konfirmasi, false jika batal/tutup
 */
export function confirm({ title = 'Konfirmasi', message, confirmLabel = 'Ya', cancelLabel = 'Batal', danger = false }) {
  return new Promise(resolve => {
    let resolved = false;
    const settle = (val) => {
      if (!resolved) {
        resolved = true;
        resolve(val);
      }
    };

    openModal({
      title,
      content: `<p style="margin:0;">${escapeHtml(message)}</p>`,
      dismissible: true,
      onClose: () => settle(false),
      actions: [
        { label: cancelLabel, variant: 'outline', onClick: () => settle(false) },
        { label: confirmLabel, variant: danger ? 'danger' : 'primary', onClick: () => settle(true) }
      ]
    });
  });
}