// ============================================================
// RIWAYAT — List transaksi, filter, detail, void
// ============================================================

import * as state from '../core/state.js';
import * as queue from '../core/queue.js';
import * as sync from './sync.js';
import { on } from '../core/events.js';
import { escapeHtml, formatRp, formatDateKey } from '../core/utils.js';
import { toastInfo, toastSuccess, toastError } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { emptyState } from '../components/emptyState.js';
import { badge } from '../components/badge.js';
import { renderIcon } from '../components/icon.js';

const filter = {
  start: '',
  end: '',
  search: ''
};

let wired = false;

// ============================================================
// INIT
// ============================================================

export function init() {
  on('state:transactions', () => {
    if (isOnPage()) renderList();
  });

  on('page:show', ({ page }) => {
    if (page === 'riwayat') {
      wireOnce();
      renderList();
    }
  });

  if (isOnPage()) {
    wireOnce();
    renderList();
  }
}

function isOnPage() {
  const page = document.getElementById('page-riwayat');
  return page && page.classList.contains('active');
}

function wireOnce() {
  if (wired) return;
  wired = true;

  document.getElementById('riwayatStart')?.addEventListener('change', (e) => {
    filter.start = e.target.value;
    renderList();
  });

  document.getElementById('riwayatEnd')?.addEventListener('change', (e) => {
    filter.end = e.target.value;
    renderList();
  });

  let searchTimer;
  document.getElementById('riwayatSearch')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      filter.search = e.target.value.trim();
      renderList();
    }, 200);
  });

  document.getElementById('riwayatClearFilter')?.addEventListener('click', () => {
    filter.start = '';
    filter.end = '';
    filter.search = '';
    const startEl = document.getElementById('riwayatStart');
    const endEl = document.getElementById('riwayatEnd');
    const searchEl = document.getElementById('riwayatSearch');
    if (startEl) startEl.value = '';
    if (endEl) endEl.value = '';
    if (searchEl) searchEl.value = '';
    renderList();
  });

  document.getElementById('riwayatList')?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-tx-id]');
    if (card) openDetailModal(card.dataset.txId);
  });
}

// ============================================================
// RENDER LIST
// ============================================================

function txDateKey(tx) {
  const d = new Date(tx.iso_date);
  if (isNaN(d.getTime())) return '';
  return formatDateKey(d);
}

function renderList() {
  const listEl = document.getElementById('riwayatList');
  const countEl = document.getElementById('riwayatCount');
  if (!listEl) return;

  const all = state.get('transactions') || [];
  const sorted = [...all].sort((a, b) => {
    const ta = new Date(a.iso_date).getTime() || 0;
    const tb = new Date(b.iso_date).getTime() || 0;
    return tb - ta;
  });

  const filtered = sorted.filter(tx => {
    const dk = txDateKey(tx);
    if (filter.start && dk && dk < filter.start) return false;
    if (filter.end && dk && dk > filter.end) return false;
    if (filter.search) {
      const q = filter.search.toLowerCase();
      const hay = [
        tx.customers,
        tx.petugas,
        tx.tx_id,
        ...(tx.items || []).map(it => it.name)
      ].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (countEl) {
    countEl.textContent = filtered.length === all.length
      ? `${all.length} transaksi`
      : `${filtered.length} dari ${all.length} transaksi`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = emptyState({
      icon: 'history',
      title: all.length === 0 ? 'Belum ada transaksi' : 'Tidak ada yang cocok',
      description: all.length === 0
        ? 'Transaksi dari Kasir akan muncul di sini.'
        : 'Ubah filter atau kata pencarian.'
    });
    return;
  }

  listEl.innerHTML = filtered.map(renderCard).join('');
}

function renderCard(tx) {
  const itemCount = (tx.items || []).length;
  const totalQty = (tx.items || []).reduce((s, it) => s + (Number(it.qty) || 0), 0);

  const badges = [];
  if (tx.voided) badges.push(badge('VOID', 'danger'));
  badges.push(badge(tx.payment_method || 'Tunai', 'neutral'));
  if (tx.role === 'admin') badges.push(badge('Admin', 'info'));

  return `
    <button type="button" class="riwayat-card ${tx.voided ? 'is-voided' : ''}" data-tx-id="${escapeHtml(tx.tx_id)}">
      <div class="riwayat-card-head">
        <div class="riwayat-card-date">
          <strong>${escapeHtml(tx.date_str || '-')}</strong>
          <span class="riwayat-card-time">${escapeHtml(tx.time_str || '')}</span>
        </div>
        <div class="riwayat-card-total">${formatRp(tx.final_total)}</div>
      </div>
      <div class="riwayat-card-meta">
        ${tx.customers ? `<div class="riwayat-meta-line">👤 ${escapeHtml(tx.customers)}</div>` : ''}
        <div class="riwayat-meta-line">🧑‍💼 ${escapeHtml(tx.petugas || '-')}</div>
        <div class="riwayat-meta-line">📦 ${itemCount} item · ${totalQty} unit</div>
      </div>
      <div class="riwayat-card-badges">${badges.join('')}</div>
    </button>
  `;
}

// ============================================================
// DETAIL MODAL
// ============================================================

function openDetailModal(txId) {
  const tx = (state.get('transactions') || []).find(t => String(t.tx_id) === String(txId));
  if (!tx) return;

  const itemsHtml = (tx.items || []).map(it => {
    const nameLine = [
      it.name,
      it.varian && it.varian !== '-' ? it.varian : '',
      it.ukuran && it.ukuran !== '-' ? it.ukuran : ''
    ].filter(Boolean).join(' · ');
    return `
      <div class="riwayat-detail-item">
        <div class="riwayat-detail-item-name">${escapeHtml(nameLine)}</div>
        <div class="riwayat-detail-item-line">
          <span>${it.qty} × ${formatRp(it.price)}</span>
          <span>${formatRp(it.total)}</span>
        </div>
      </div>
    `;
  }).join('');

  const canVoid = !tx.voided && state.isAdmin();

  const content = `
    <div class="riwayat-detail-info">
      <div class="riwayat-detail-row">
        <span>Tanggal</span>
        <strong>${escapeHtml(tx.date_str || '-')} · ${escapeHtml(tx.time_str || '')}</strong>
      </div>
      <div class="riwayat-detail-row">
        <span>Petugas</span>
        <strong>${escapeHtml(tx.petugas || '-')} (${escapeHtml(tx.role || '-')})</strong>
      </div>
      ${tx.customers ? `
        <div class="riwayat-detail-row">
          <span>Pelanggan</span>
          <strong>${escapeHtml(tx.customers)}</strong>
        </div>
      ` : ''}
      <div class="riwayat-detail-row">
        <span>Pembayaran</span>
        <strong>${escapeHtml(tx.payment_method || 'Tunai')}</strong>
      </div>
      <div class="riwayat-detail-row">
        <span>ID Transaksi</span>
        <strong style="font-family:var(--font-mono); font-size:0.75rem;">${escapeHtml(tx.tx_id)}</strong>
      </div>
      ${tx.voided ? `
        <div class="riwayat-detail-void-banner">
          ${renderIcon('ban', { size: 16 })}
          <div>
            <strong>VOID</strong>
            <div style="font-size:0.8125rem;">Alasan: ${escapeHtml(tx.void_reason || '-')}</div>
          </div>
        </div>
      ` : ''}
    </div>

    <hr class="riwayat-detail-divider">

    <div class="riwayat-detail-items">
      ${itemsHtml || '<div class="text-muted">Tidak ada item</div>'}
    </div>

    <hr class="riwayat-detail-divider">

    <div class="riwayat-detail-summary">
      <div class="riwayat-detail-row">
        <span>Subtotal</span>
        <span>${formatRp(tx.subtotal)}</span>
      </div>
      ${tx.diskon > 0 ? `
        <div class="riwayat-detail-row text-danger">
          <span>Diskon</span>
          <span>− ${formatRp(tx.diskon)}</span>
        </div>
      ` : ''}
      <div class="riwayat-detail-row riwayat-detail-total">
        <strong>TOTAL</strong>
        <strong>${formatRp(tx.final_total)}</strong>
      </div>
    </div>
  `;

  const actions = [
    { label: 'Tutup', variant: 'outline', onClick: () => {} }
  ];
  if (canVoid) {
    actions.push({
      label: 'Void Transaksi',
      variant: 'danger',
      onClick: () => openVoidModal(tx)
    });
  }

  openModal({
    title: 'Detail Transaksi',
    content,
    dismissible: true,
    actions: actions
  });
}

// ============================================================
// VOID MODAL
// ============================================================

function openVoidModal(tx) {
  const content = `
    <p style="margin-bottom:12px;">
      Yakin <strong>void</strong> transaksi ini?
    </p>
    <p style="margin-bottom:12px; font-size:0.8125rem; color:var(--text-secondary);">
      Total: <strong>${formatRp(tx.final_total)}</strong> · ${escapeHtml(tx.date_str || '')} ${escapeHtml(tx.time_str || '')}
    </p>
    <p style="margin-bottom:12px; font-size:0.8125rem; color:var(--text-secondary);">
      ⚠️ Stok item akan dikembalikan. Transaksi tetap tercatat dengan status VOID.
    </p>
    <div class="form-field">
      <label for="voidReasonSelect">Alasan Void</label>
      <select id="voidReasonSelect">
        <option value="Salah input">Salah input</option>
        <option value="Pembeli batal">Pembeli batal</option>
        <option value="Barang rusak">Barang rusak</option>
        <option value="Lainnya">Lainnya</option>
      </select>
    </div>
    <div class="form-field" id="voidReasonCustomField" hidden>
      <label for="voidReasonCustom">Alasan lainnya</label>
      <input type="text" id="voidReasonCustom" placeholder="Jelaskan alasan void...">
    </div>
    <div class="inv-form-error" id="voidError" hidden></div>
  `;

  const modal = openModal({
    title: 'Void Transaksi',
    content,
    dismissible: true,
    actions: [
      { label: 'Batal', variant: 'outline', onClick: () => {} },
      { label: 'Void', variant: 'danger', closeOnClick: false, onClick: () => handleVoid(tx, modal) }
    ]
  });

  if (!modal) return;

  const select = modal.querySelector('#voidReasonSelect');
  const customField = modal.querySelector('#voidReasonCustomField');
  const customInput = modal.querySelector('#voidReasonCustom');

  select?.addEventListener('change', () => {
    const isCustom = select.value === 'Lainnya';
    customField.hidden = !isCustom;
    customInput.required = isCustom;
    if (isCustom) setTimeout(() => customInput.focus(), 50);
  });
}

async function handleVoid(tx, modal) {
  const errEl = modal.querySelector('#voidError');
  const showErr = (m) => {
    if (errEl) { errEl.textContent = m; errEl.hidden = false; }
    toastError(m);
  };

  const select = modal.querySelector('#voidReasonSelect');
  const customInput = modal.querySelector('#voidReasonCustom');

  let reason = select?.value || '';
  if (reason === 'Lainnya') {
    const custom = customInput?.value.trim() || '';
    if (!custom) return showErr('Alasan tidak boleh kosong');
    reason = custom;
  }
  if (!reason) return showErr('Alasan wajib diisi');

  closeModal();

  // Optimistic update — voided langsung di state lokal
  const transactions = state.get('transactions') || [];
  const updated = transactions.map(t => {
    if (String(t.tx_id) !== String(tx.tx_id)) return t;
    return {
      ...t,
      voided: true,
      void_reason: reason,
      void_at: new Date().toISOString()
    };
  });
  state.set('transactions', updated);

  queue.enqueue('transaction_void', { tx_id: tx.tx_id, reason });

  toastInfo('Memproses void...');

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError(`Void tersimpan di antrean: ${result.error.message}`);
    } else if (result.skipped === 'offline') {
      toastInfo('Void tersimpan di antrean (offline)');
    } else if (result.synced) {
      toastSuccess('Transaksi di-void — stok dikembalikan');
    }
  } catch (e) {
    toastError('Void tersimpan di antrean: ' + (e.message || e));
  }

  renderList();
}