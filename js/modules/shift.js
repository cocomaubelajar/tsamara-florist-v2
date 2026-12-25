// ============================================================
// SHIFT — Tutup Shift: ringkasan, pengeluaran, rekonsiliasi, kirim
// ============================================================

import * as state from '../core/state.js';
import * as queue from '../core/queue.js';
import * as sync from './sync.js';
import * as storage from '../core/storage.js';
import { on } from '../core/events.js';
import {
  escapeHtml, formatRp, createUniqueId,
  formatDateLong, formatTime
} from '../core/utils.js';
import { toastInfo, toastSuccess, toastError } from '../components/toast.js';
import { confirm } from '../components/confirm.js';
import { renderIcon } from '../components/icon.js';

const DRAFT_KEY = 'shiftDraft';
const LAST_CLOSE_KEY = 'lastShiftClose';

const KATEGORI_PENGELUARAN = [
  { value: 'operasional', label: 'Operasional', prefix: '[Ops]' },
  { value: 'setor_pemilik', label: 'Setor Pemilik', prefix: '[Setor]' }
];

let draft = { modal: 0, pengeluaran: [] };
let opsiSisa = 'pulang';
let wired = false;
let currentShift = null;
let lastShiftCloseResponse = null;

// ============================================================
// INIT
// ============================================================

export function init() {
  loadDraft();

  // Listen queue response untuk shift_close (email status)
  on('queue:synced', ({ item, response }) => {
    if (item && item.type === 'shift_close') {
      lastShiftCloseResponse = response || null;
    }
  });

  on('state:transactions', () => {
    if (isOnPage()) render();
  });

  on('page:show', ({ page }) => {
    if (page === 'shift') {
      wireOnce();
      render();
    }
  });

  if (isOnPage()) {
    wireOnce();
    render();
  }
}

function isOnPage() {
  const page = document.getElementById('page-shift');
  return page && page.classList.contains('active');
}

function loadDraft() {
  const saved = storage.get(DRAFT_KEY, null);
  if (saved && typeof saved === 'object') {
    draft = {
      modal: Number(saved.modal) || 0,
      pengeluaran: Array.isArray(saved.pengeluaran) ? saved.pengeluaran : []
    };
  }
}

function saveDraft() {
  storage.set(DRAFT_KEY, draft);
}

function wireOnce() {
  if (wired) return;
  wired = true;

  document.getElementById('shiftModal')?.addEventListener('input', (e) => {
    draft.modal = Math.max(0, Number(e.target.value) || 0);
    saveDraft();
    updateCalc();
  });

  document.getElementById('shiftAddPengeluaranBtn')?.addEventListener('click', () => {
    draft.pengeluaran.push({
      id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      kategori: 'operasional',
      nama: '',
      nominal: 0
    });
    saveDraft();
    renderPengeluaranList();
    updateCalc();
  });

  document.getElementById('shiftPengeluaranList')?.addEventListener('input', (e) => {
    const row = e.target.closest('[data-p-id]');
    if (!row) return;
    const item = draft.pengeluaran.find(p => p.id === row.dataset.pId);
    if (!item) return;

    if (e.target.dataset.field === 'nama') item.nama = e.target.value;
    else if (e.target.dataset.field === 'nominal') item.nominal = Math.max(0, Number(e.target.value) || 0);

    saveDraft();
    updateCalc();
  });

  document.getElementById('shiftPengeluaranList')?.addEventListener('change', (e) => {
    const row = e.target.closest('[data-p-id]');
    if (!row) return;
    const item = draft.pengeluaran.find(p => p.id === row.dataset.pId);
    if (!item) return;

    if (e.target.dataset.field === 'kategori') {
      item.kategori = e.target.value;
      saveDraft();
    }
  });

  document.getElementById('shiftPengeluaranList')?.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-del-p-id]');
    if (!delBtn) return;
    draft.pengeluaran = draft.pengeluaran.filter(p => p.id !== delBtn.dataset.delPId);
    saveDraft();
    renderPengeluaranList();
    updateCalc();
  });

  document.getElementById('shiftFisikTunai')?.addEventListener('input', updateReconcile);

  document.getElementById('shiftSubmitBtn')?.addEventListener('click', submitShift);

  document.querySelectorAll('.shift-option-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      opsiSisa = btn.dataset.opsi;
      document.querySelectorAll('.shift-option-btn').forEach(b => {
        b.classList.toggle('active', b === btn);
      });
    });
  });
}

// ============================================================
// COMPUTE SHIFT
// ============================================================

function computeShift() {
  const session = state.get('session');
  if (!session) return null;
  const userName = session.user?.name || 'User';

  const lastCloses = storage.get(LAST_CLOSE_KEY, {}) || {};
  const lastClose = lastCloses[userName] || '';
  const lastCloseTime = lastClose ? new Date(lastClose).getTime() : 0;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);
  const todayStartTime = todayStart.getTime();
  const todayEndTime = todayEnd.getTime();

  const all = state.get('transactions') || [];
  const shiftTx = all.filter(tx => {
    if (tx.voided) return false;
    if (tx.petugas !== userName) return false;
    const txTime = new Date(tx.iso_date).getTime();
    if (isNaN(txTime)) return false;
    if (txTime < todayStartTime || txTime > todayEndTime) return false;
    if (txTime < lastCloseTime) return false;
    return true;
  });

  const tunai = shiftTx
    .filter(tx => tx.payment_method === 'Tunai')
    .reduce((s, tx) => s + (Number(tx.final_total) || 0), 0);

  const nonTunai = shiftTx
    .filter(tx => tx.payment_method !== 'Tunai')
    .reduce((s, tx) => s + (Number(tx.final_total) || 0), 0);

  return {
    userName,
    txCount: shiftTx.length,
    tunai,
    nonTunai,
    total: tunai + nonTunai,
    transactions: shiftTx,
    lastClose
  };
}

// ============================================================
// RENDER
// ============================================================

function render() {
  const session = state.get('session');
  if (!session) return;

  const subtitle = document.getElementById('shiftSubtitle');
  if (subtitle) {
    subtitle.textContent = `${session.user?.name || 'User'} · ${formatDateLong(new Date())}`;
  }

  currentShift = computeShift();
  if (!currentShift) return;

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('shiftPenghasilan', formatRp(currentShift.total));
  setText('shiftTxCount', String(currentShift.txCount));
  setText('shiftTunai', formatRp(currentShift.tunai));
  setText('shiftNonTunai', formatRp(currentShift.nonTunai));

  const modalInput = document.getElementById('shiftModal');
  if (modalInput && modalInput.value === '' && draft.modal > 0) {
    modalInput.value = draft.modal;
  }

  renderPengeluaranList();
  updateCalc();
}

function renderPengeluaranList() {
  const listEl = document.getElementById('shiftPengeluaranList');
  if (!listEl) return;

  if (draft.pengeluaran.length === 0) {
    listEl.innerHTML = '<div class="shift-pengeluaran-empty">Belum ada pengeluaran</div>';
    return;
  }

  listEl.innerHTML = draft.pengeluaran.map(p => {
    const kategori = p.kategori || 'operasional';
    return `
      <div class="shift-pengeluaran-row" data-p-id="${escapeHtml(p.id)}">
        <select data-field="kategori">
          ${KATEGORI_PENGELUARAN.map(k => `<option value="${k.value}" ${k.value === kategori ? 'selected' : ''}>${escapeHtml(k.label)}</option>`).join('')}
        </select>
        <input type="text" placeholder="Keterangan" value="${escapeHtml(p.nama || '')}" data-field="nama">
        <input type="number" inputmode="numeric" placeholder="Rp" value="${p.nominal || ''}" min="0" data-field="nominal">
        <button type="button" class="shift-pengeluaran-del" data-del-p-id="${escapeHtml(p.id)}" aria-label="Hapus">×</button>
      </div>
    `;
  }).join('');
}

function updateCalc() {
  if (!currentShift) return;

  const modal = draft.modal || 0;
  const pengeluaranTotal = draft.pengeluaran.reduce((s, p) => s + (Number(p.nominal) || 0), 0);
  // Sisa kas laci hanya menghitung uang tunai fisik (QRIS/transfer tidak ada di laci)
  const sisa = modal + currentShift.tunai - pengeluaranTotal;

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  setText('shiftPengeluaranTotal', formatRp(pengeluaranTotal));
  setText('shiftCalcModal', '+ ' + formatRp(modal));
  setText('shiftCalcPenghasilan', '+ ' + formatRp(currentShift.tunai));
  setText('shiftCalcPengeluaran', '− ' + formatRp(pengeluaranTotal));
  setText('shiftCalcSisa', formatRp(sisa));

  updateReconcile();
}

function updateReconcile() {
  const fisikInput = document.getElementById('shiftFisikTunai');
  const resultEl = document.getElementById('shiftReconcileResult');
  if (!fisikInput || !resultEl) return;

  const rawValue = fisikInput.value;
  const fisik = Number(rawValue);
  if (rawValue === '' || !Number.isFinite(fisik)) {
    resultEl.hidden = true;
    return;
  }

  if (!currentShift) return;

  const modal = draft.modal || 0;
  const pengeluaranTotal = draft.pengeluaran.reduce((s, p) => s + (Number(p.nominal) || 0), 0);
  const expectedTunai = modal + currentShift.tunai - pengeluaranTotal;
  const selisih = fisik - expectedTunai;

  resultEl.hidden = false;

  const isOk = selisih === 0;
  const isPositive = selisih > 0;
  const cls = isOk ? 'is-ok' : isPositive ? 'is-more' : 'is-less';
  const label = isOk ? '✓ Sesuai' : isPositive ? '⚠️ Lebih' : '⚠️ Kurang';
  const sign = isPositive ? '+' : '';

  resultEl.innerHTML = `
    <div class="shift-reconcile-row">
      <span>Seharusnya di laci</span>
      <span>${formatRp(expectedTunai)}</span>
    </div>
    <div class="shift-reconcile-row">
      <span>Fisik di laci</span>
      <span>${formatRp(fisik)}</span>
    </div>
    <div class="shift-reconcile-row shift-reconcile-selisih ${cls}">
      <strong>${label}</strong>
      <strong>${isOk ? '' : (sign + formatRp(selisih))}</strong>
    </div>
  `;
}

// ============================================================
// SUBMIT
// ============================================================

async function submitShift() {
  if (!currentShift) return;

  const session = state.get('session');
  if (!session) return;

  const btn = document.getElementById('shiftSubmitBtn');
  if (!btn) return;

  const modal = draft.modal || 0;
  const pengeluaranItems = draft.pengeluaran
    .filter(p => Number(p.nominal) > 0)
    .map(p => {
      const kat = KATEGORI_PENGELUARAN.find(k => k.value === (p.kategori || 'operasional'));
      const prefix = kat ? kat.prefix : '[Ops]';
      const nama = p.nama && p.nama.trim() ? p.nama.trim() : (kat ? kat.label : 'Pengeluaran');
      return {
        nama: `${prefix} ${nama}`,
        nominal: Number(p.nominal),
        kategori: p.kategori || 'operasional'
      };
    });

  const pengeluaranTotal = pengeluaranItems.reduce((s, p) => s + p.nominal, 0);
  const penghasilan = currentShift.total;
  const sisa = modal + penghasilan - pengeluaranTotal;

  // Edge case: shift kosong
  if (currentShift.txCount === 0 && pengeluaranTotal === 0 && modal === 0) {
    const ok = await confirm({
      title: 'Shift Kosong',
      message: 'Tidak ada transaksi atau pengeluaran hari ini. Tetap kirim laporan?',
      confirmLabel: 'Kirim',
      cancelLabel: 'Batal'
    });
    if (!ok) return;
  }

  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `${renderIcon('loader', { size: 18, className: 'icon-spin' })} <span>Mengirim...</span>`;

  const now = new Date();
  const fisikRaw = document.getElementById('shiftFisikTunai')?.value ?? '';
  const kasFisik = fisikRaw !== '' && Number.isFinite(Number(fisikRaw)) ? Number(fisikRaw) : null;
  const sisaTunai = modal + currentShift.tunai - pengeluaranTotal;
  const close = {
    closeId: createUniqueId('close'),
    isoDate: now.toISOString(),
    date: formatDateLong(now),
    time: formatTime(now),
    modal,
    penghasilan: currentShift.total,
    penghasilanTunai: currentShift.tunai,
    penghasilanNonTunai: currentShift.nonTunai,
    txCount: currentShift.txCount,
    pengeluaran: pengeluaranItems,
    sisa: sisaTunai,
    kasFisik,
    opsi: opsiSisa
  };

  lastShiftCloseResponse = null;
  queue.enqueue('shift_close', { close });

  let syncResult = null;
  try {
    syncResult = await sync.doSync();
  } catch (e) {
    console.error('[shift] sync error:', e);
  }

  // Tandai shift ditutup (persist)
  const lastCloses = storage.get(LAST_CLOSE_KEY, {}) || {};
  lastCloses[currentShift.userName] = now.toISOString();
  storage.set(LAST_CLOSE_KEY, lastCloses);

  // Reset draft (pengeluaran clear, modal clear)
  draft.pengeluaran = [];
  draft.modal = 0;
  saveDraft();
  resetForm();

  // Feedback
  if (syncResult?.error) {
    toastError(`Tersimpan di antrean. Sinkron gagal: ${syncResult.error.message}`);
  } else if (syncResult?.skipped === 'offline') {
    toastInfo('Tersimpan di antrean (offline). Akan dikirim saat online.');
  } else if (syncResult?.synced) {
    if (lastShiftCloseResponse) {
      if (lastShiftCloseResponse.email_sent) {
        toastSuccess('Laporan terkirim + email ke owner ✓');
      } else if (lastShiftCloseResponse.email_error) {
        toastError('Data tersimpan, tapi email gagal: ' + lastShiftCloseResponse.email_error);
      } else {
        toastSuccess('Laporan tutup shift terkirim');
      }
    } else {
      toastSuccess('Laporan tutup shift terkirim');
    }
  }

  // Re-render (seharusnya 0 tx, 0 penghasilan setelah close)
  render();

  // Restore button
  btn.disabled = false;
  btn.innerHTML = originalHtml;
}

function resetForm() {
  const modalInput = document.getElementById('shiftModal');
  if (modalInput) modalInput.value = '';

  const fisikInput = document.getElementById('shiftFisikTunai');
  if (fisikInput) fisikInput.value = '';

  const resultEl = document.getElementById('shiftReconcileResult');
  if (resultEl) resultEl.hidden = true;

  opsiSisa = 'pulang';
  document.querySelectorAll('.shift-option-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.opsi === 'pulang');
  });

  renderPengeluaranList();
  updateCalc();
}