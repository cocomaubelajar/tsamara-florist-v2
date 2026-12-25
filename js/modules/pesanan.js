// ============================================================
// PESANAN — Pesanan pelanggan: tambah, filter, toggle, edit, hapus, konversi
// ============================================================

import * as state from '../core/state.js';
import * as queue from '../core/queue.js';
import * as sync from './sync.js';
import * as kasir from './kasir.js';
import * as router from '../core/router.js';
import { on } from '../core/events.js';
import { escapeHtml, debounce, formatDateLong } from '../core/utils.js';
import { toastInfo, toastSuccess, toastError } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirm } from '../components/confirm.js';
import { emptyState } from '../components/emptyState.js';
import { renderIcon } from '../components/icon.js';

const filter = {
  status: 'belum',
  search: ''
};

let wired = false;
let activeModal = null;

// ============================================================
// INIT
// ============================================================

export function init() {
  on('state:pesanan', () => {
    if (isOnPage()) renderList();
  });

  on('page:show', ({ page }) => {
    if (page === 'pesanan') {
      wireOnce();
      renderAll();
    }
  });

  if (isOnPage()) {
    wireOnce();
    renderAll();
  }
}

function isOnPage() {
  const page = document.getElementById('page-pesanan');
  return page && page.classList.contains('active');
}

function wireOnce() {
  if (wired) return;
  wired = true;

  document.getElementById('pesananAddBtn')?.addEventListener('click', () => {
    openFormModal(null);
  });

  document.getElementById('pesananSearch')?.addEventListener('input', debounce((e) => {
    filter.search = e.target.value.trim();
    renderList();
  }, 200));

  const root = document.getElementById('pesananRoot');
  if (!root) return;

  root.addEventListener('click', (e) => {
    const filterChip = e.target.closest('[data-filter]');
    if (filterChip) {
      filter.status = filterChip.dataset.filter;
      renderChips();
      renderList();
      return;
    }

    const checkBtn = e.target.closest('[data-check-id]');
    if (checkBtn) {
      toggleStatus(checkBtn.dataset.checkId);
      return;
    }

    const convertBtn = e.target.closest('[data-convert-id]');
    if (convertBtn) {
      convertToKasir(convertBtn.dataset.convertId);
      return;
    }

    const editBtn = e.target.closest('[data-edit-id]');
    if (editBtn) {
      openFormModal(editBtn.dataset.editId);
      return;
    }

    const delBtn = e.target.closest('[data-del-id]');
    if (delBtn) {
      deleteItem(delBtn.dataset.delId);
      return;
    }
  });
}

// ============================================================
// RENDER
// ============================================================

function renderAll() {
  renderChips();
  renderList();
}

function renderChips() {
  const el = document.getElementById('pesananFilterChips');
  if (!el) return;
  const opts = [
    { value: 'belum', label: '⏳ Belum Selesai' },
    { value: 'semua', label: '📋 Semua' }
  ];
  el.innerHTML = opts.map(o => `
    <button type="button" class="filter-chip ${filter.status === o.value ? 'active' : ''}" data-filter="${o.value}">
      ${escapeHtml(o.label)}
    </button>
  `).join('');
}

function renderList() {
  const listEl = document.getElementById('pesananList');
  const countEl = document.getElementById('pesananCount');
  if (!listEl) return;

  const all = state.get('pesanan') || [];
  const pendingCount = all.filter(p => String(p.status).toLowerCase() !== 'sudah').length;

  const filtered = all.filter(p => {
    const isDone = String(p.status).toLowerCase() === 'sudah';
    if (filter.status === 'belum' && isDone) return false;
    if (filter.search) {
      const q = filter.search.toLowerCase();
      const hay = [p.customer, p.tanaman, p.deskripsi].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Sort: belum dulu, lalu by tanggal terdekat, lalu created_at
  filtered.sort((a, b) => {
    const aDone = String(a.status).toLowerCase() === 'sudah';
    const bDone = String(b.status).toLowerCase() === 'sudah';
    if (aDone !== bDone) return aDone ? 1 : -1;
    const aTgl = a.tanggal ? new Date(a.tanggal).getTime() || Infinity : Infinity;
    const bTgl = b.tanggal ? new Date(b.tanggal).getTime() || Infinity : Infinity;
    if (aTgl !== bTgl) return aTgl - bTgl;
    const aC = new Date(a.created_at).getTime() || 0;
    const bC = new Date(b.created_at).getTime() || 0;
    return bC - aC;
  });

  if (countEl) {
    const total = all.length;
    if (total === 0) {
      countEl.textContent = 'Belum ada pesanan';
    } else if (filter.status === 'belum') {
      countEl.textContent = `${pendingCount} belum selesai · ${total} total`;
    } else {
      countEl.textContent = `${filtered.length} pesanan`;
    }
  }

  if (filtered.length === 0) {
    listEl.innerHTML = emptyState({
      icon: 'clipboard-list',
      title: all.length === 0 ? 'Belum ada pesanan' : 'Tidak ada yang cocok',
      description: all.length === 0
        ? 'Klik "Tambah Pesanan" untuk mulai catat pesanan.'
        : (filter.status === 'belum' ? 'Semua pesanan sudah selesai! 🎉' : 'Coba kata kunci lain.')
    });
    return;
  }

  listEl.innerHTML = filtered.map(renderCard).join('');
}

function parseLocalDate(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T12:00:00') : new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function isUrgent(p) {
  if (String(p.status).toLowerCase() === 'sudah') return false;
  const tgl = parseLocalDate(p.tanggal);
  if (!tgl) return false;
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  return tgl <= endOfToday;
}

function renderCard(p) {
  const isDone = String(p.status).toLowerCase() === 'sudah';
  const urgent = isUrgent(p);
  const parsedTgl = parseLocalDate(p.tanggal);
  const tanggalStr = parsedTgl ? formatDateLong(parsedTgl) : '';

  return `
    <div class="pesanan-card ${isDone ? 'is-done' : ''}">
      <div class="pesanan-head">
        <div class="pesanan-customer">${escapeHtml(p.customer)}</div>
        <div class="pesanan-qty">×${p.jumlah}</div>
      </div>
      <div class="pesanan-tanaman">🌱 ${escapeHtml(p.tanaman)}</div>
      ${tanggalStr ? `
        <div class="pesanan-tanggal ${urgent ? 'is-urgent' : ''}">
          ${urgent ? '⚠️' : '📅'} ${escapeHtml(tanggalStr)}
        </div>
      ` : '<div class="pesanan-tanggal">📅 Tanggal menyusul</div>'}
      ${p.deskripsi ? `<div class="pesanan-deskripsi">📝 ${escapeHtml(p.deskripsi)}</div>` : ''}
      <div class="pesanan-actions">
        ${isDone ? `
          <button type="button" class="pesanan-check-btn is-checked" data-check-id="${escapeHtml(p.pesanan_id)}">
            ✓ Sudah
          </button>
        ` : `
          <button type="button" class="pesanan-check-btn" data-check-id="${escapeHtml(p.pesanan_id)}">
            Tandai Selesai
          </button>
          <button type="button" class="pesanan-convert-btn" data-convert-id="${escapeHtml(p.pesanan_id)}" title="Buka di Kasir">
            ${renderIcon('shopping-cart', { size: 14 })}
            <span>Kasir</span>
          </button>
        `}
        <button type="button" class="btn-small btn-outline" data-edit-id="${escapeHtml(p.pesanan_id)}" title="Edit">
          ${renderIcon('edit', { size: 14 })}
        </button>
        <button type="button" class="btn-small btn-outline" data-del-id="${escapeHtml(p.pesanan_id)}" title="Hapus" style="flex: 0 0 auto; padding: 6px 10px;">
          ${renderIcon('trash', { size: 14 })}
        </button>
      </div>
    </div>
  `;
}

// ============================================================
// FORM MODAL (TAMBAH / EDIT)
// ============================================================

function openFormModal(pesananId) {
  const existing = pesananId
    ? (state.get('pesanan') || []).find(p => String(p.pesanan_id) === String(pesananId))
    : null;
  const isEdit = Boolean(existing);

  const defTanggal = existing?.tanggal || '';

  const content = `
    <form id="pesananForm" novalidate>
      <div class="form-field">
        <label for="pesCustomer">Nama Pelanggan</label>
        <input type="text" id="pesCustomer" value="${escapeHtml(existing?.customer || '')}" placeholder="Contoh: Bu Sari" required autofocus>
      </div>

      <div class="form-field">
        <label for="pesTanaman">Tanaman / Produk</label>
        <input type="text" id="pesTanaman" value="${escapeHtml(existing?.tanaman || '')}" placeholder="Nama tanaman atau produk" required>
      </div>

      <div class="grid-2">
        <div class="form-field">
          <label for="pesJumlah">Jumlah</label>
          <input type="number" inputmode="numeric" id="pesJumlah" value="${existing?.jumlah ?? 1}" min="1" required>
        </div>
        <div class="form-field">
          <label for="pesTanggal">Tanggal Ambil</label>
          <input type="date" id="pesTanggal" value="${escapeHtml(defTanggal)}">
        </div>
      </div>

      <div class="form-field">
        <label for="pesDeskripsi">Catatan (opsional)</label>
        <textarea id="pesDeskripsi" rows="2" placeholder="Ukuran, warna, permintaan khusus, dll">${escapeHtml(existing?.deskripsi || '')}</textarea>
      </div>

      <div class="inv-form-error" id="pesananFormError" hidden></div>
    </form>
  `;

  const modal = openModal({
    title: isEdit ? 'Edit Pesanan' : 'Tambah Pesanan',
    content,
    dismissible: true,
    actions: [
      { label: 'Batal', variant: 'outline', onClick: () => {} },
      { label: isEdit ? 'Simpan' : 'Tambah', variant: 'primary', onClick: () => handleSave(existing) }
    ]
  });

  if (!modal) return;
  activeModal = modal;
  setTimeout(() => modal.querySelector('#pesCustomer')?.focus(), 100);
}

async function handleSave(existing) {
  const modal = activeModal;
  if (!modal) return;

  const errEl = modal.querySelector('#pesananFormError');
  const showErr = (msg) => {
    if (errEl) { errEl.textContent = msg; errEl.hidden = false; }
    toastError(msg);
  };

  const getVal = (id) => {
    const el = modal.querySelector('#' + id);
    return el ? el.value.trim() : '';
  };

  const customer = getVal('pesCustomer');
  const tanaman = getVal('pesTanaman');
  const jumlah = Number(getVal('pesJumlah'));
  const tanggal = getVal('pesTanggal');
  const deskripsi = getVal('pesDeskripsi');

  if (!customer) return showErr('Nama pelanggan wajib diisi');
  if (!tanaman) return showErr('Tanaman / produk wajib diisi');
  if (!Number.isFinite(jumlah) || jumlah < 1) return showErr('Jumlah minimal 1');

  const item = {
    pesanan_id: existing?.pesanan_id || '',
    customer,
    tanaman,
    jumlah,
    tanggal,
    deskripsi,
    status: existing?.status || 'belum',
    selesai_at: existing?.selesai_at || '',
    created_at: existing?.created_at || new Date().toISOString()
  };

  queue.enqueue('pesanan_upsert', { ops: [{ op: 'upsert', item }] });

  closeModal();
  activeModal = null;
  toastInfo('Menyimpan...');

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Sinkron gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Tersimpan di antrean.');
    } else if (result.synced) {
      toastSuccess(existing ? 'Perubahan disimpan' : 'Pesanan ditambahkan');
    }
  } catch (e) {
    toastError('Gagal menyimpan: ' + (e.message || e));
  }

  renderList();
}

// ============================================================
// TOGGLE STATUS
// ============================================================

async function toggleStatus(pesananId) {
  const all = state.get('pesanan') || [];
  const item = all.find(p => String(p.pesanan_id) === String(pesananId));
  if (!item) return;

  const wasDone = String(item.status).toLowerCase() === 'sudah';
  const nowDone = !wasDone;

  const updated = {
    ...item,
    status: nowDone ? 'sudah' : 'belum',
    selesai_at: nowDone ? new Date().toISOString() : ''
  };

  // Optimistic update
  state.set('pesanan', all.map(p => String(p.pesanan_id) === String(pesananId) ? updated : p));

  queue.enqueue('pesanan_upsert', { ops: [{ op: 'upsert', item: updated }] });

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Sinkron gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Tersimpan di antrean.');
    } else if (result.synced) {
      toastSuccess(nowDone ? 'Pesanan ditandai selesai' : 'Pesanan dikembalikan ke belum');
    }
  } catch (e) {
    toastError('Gagal: ' + (e.message || e));
  }
}

// ============================================================
// KONVERSI KE KASIR
// ============================================================

function convertToKasir(pesananId) {
  const all = state.get('pesanan') || [];
  const pesanan = all.find(p => String(p.pesanan_id) === String(pesananId));
  if (!pesanan) {
    toastError('Pesanan tidak ditemukan');
    return;
  }

  if (String(pesanan.status).toLowerCase() === 'sudah') {
    toastError('Pesanan sudah selesai');
    return;
  }

  // Preload ke cart
  const result = kasir.preloadFromPesanan(pesanan);
  if (!result.ok) {
    toastError(result.error || 'Gagal preload ke kasir');
    return;
  }

  toastSuccess(`${result.product.name} ×${result.qty} ditambahkan ke keranjang`);
  router.navigate('/kasir');
}

// ============================================================
// DELETE
// ============================================================

async function deleteItem(pesananId) {
  const item = (state.get('pesanan') || []).find(p => String(p.pesanan_id) === String(pesananId));
  if (!item) return;

  const ok = await confirm({
    title: 'Hapus Pesanan',
    message: `Hapus pesanan "${item.customer} — ${item.tanaman}"?`,
    confirmLabel: 'Hapus',
    danger: true
  });
  if (!ok) return;

  queue.enqueue('pesanan_upsert', { ops: [{ op: 'delete', item: { pesanan_id: item.pesanan_id } }] });

  // Optimistic remove
  state.set('pesanan', (state.get('pesanan') || []).filter(p => String(p.pesanan_id) !== String(pesananId)));

  toastInfo('Menghapus...');

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Sinkron gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Terhapus di antrean.');
    } else if (result.synced) {
      toastSuccess('Pesanan dihapus');
    }
  } catch (e) {
    toastError('Gagal menghapus: ' + (e.message || e));
  }
}