// ============================================================
// KULAKAN — Daftar belanja: tambah, filter, toggle, edit, hapus
// ============================================================

import * as state from '../core/state.js';
import * as queue from '../core/queue.js';
import * as sync from './sync.js';
import { on } from '../core/events.js';
import { escapeHtml, debounce } from '../core/utils.js';
import { toastInfo, toastSuccess, toastError } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirm } from '../components/confirm.js';
import { emptyState } from '../components/emptyState.js';
import { renderIcon } from '../components/icon.js';

const SATUAN_OPTIONS = ['Pcs', 'Lusin', 'Sak', 'Ikat', 'Bungkus', 'Karung'];

const filter = {
  status: 'belum', // 'belum' | 'semua'
  search: ''
};

let wired = false;
let activeModal = null;

// ============================================================
// INIT
// ============================================================

export function init() {
  on('state:kulakan', () => {
    if (isOnPage()) renderList();
  });

  on('page:show', ({ page }) => {
    if (page === 'kulakan') {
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
  const page = document.getElementById('page-kulakan');
  return page && page.classList.contains('active');
}

function wireOnce() {
  if (wired) return;
  wired = true;

  document.getElementById('kulakanAddBtn')?.addEventListener('click', () => {
    openFormModal(null);
  });

  document.getElementById('kulakanSearch')?.addEventListener('input', debounce((e) => {
    filter.search = e.target.value.trim();
    renderList();
  }, 200));

  const root = document.getElementById('kulakanRoot');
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
      toggleChecked(checkBtn.dataset.checkId);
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
  const el = document.getElementById('kulakanFilterChips');
  if (!el) return;
  const opts = [
    { value: 'belum', label: '⏳ Belum Dibeli' },
    { value: 'semua', label: '📋 Semua' }
  ];
  el.innerHTML = opts.map(o => `
    <button type="button" class="filter-chip ${filter.status === o.value ? 'active' : ''}" data-filter="${o.value}">
      ${escapeHtml(o.label)}
    </button>
  `).join('');
}

function renderList() {
  const listEl = document.getElementById('kulakanList');
  const countEl = document.getElementById('kulakanCount');
  if (!listEl) return;

  const all = state.get('kulakan') || [];
  const pendingCount = all.filter(k => !k.checked).length;

  const filtered = all.filter(k => {
    if (filter.status === 'belum' && k.checked) return false;
    if (filter.search) {
      const q = filter.search.toLowerCase();
      const hay = [k.nama, k.deskripsi].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Sort: belum dulu, lalu by created_at desc
  filtered.sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1;
    const ta = new Date(a.created_at).getTime() || 0;
    const tb = new Date(b.created_at).getTime() || 0;
    return tb - ta;
  });

  if (countEl) {
    const total = all.length;
    const shown = filtered.length;
    if (total === 0) {
      countEl.textContent = 'Belum ada item';
    } else if (filter.status === 'belum') {
      countEl.textContent = `${pendingCount} belum dibeli · ${total} total`;
    } else {
      countEl.textContent = `${shown} item`;
    }
  }

  if (filtered.length === 0) {
    listEl.innerHTML = emptyState({
      icon: 'list',
      title: all.length === 0 ? 'Daftar belanja kosong' : 'Tidak ada yang cocok',
      description: all.length === 0
        ? 'Klik "Tambah Item" untuk mulai daftar belanja.'
        : (filter.status === 'belum' ? 'Semua item sudah dibeli! 🎉' : 'Coba kata kunci lain.')
    });
    return;
  }

  listEl.innerHTML = filtered.map(renderCard).join('');
}

function renderCard(item) {
  const checked = Boolean(item.checked);
  return `
    <div class="kulakan-card ${checked ? 'is-checked' : ''}">
      <div class="kulakan-head">
        <div class="kulakan-nama">${escapeHtml(item.nama)}</div>
        <div class="kulakan-jumlah">${item.jumlah} ${escapeHtml(item.satuan || 'Pcs')}</div>
      </div>
      ${item.deskripsi ? `<div class="kulakan-deskripsi">${escapeHtml(item.deskripsi)}</div>` : ''}
      <div class="kulakan-meta">
        ${checked ? '✅ Sudah dibeli' : '⏳ Belum dibeli'}
      </div>
      <div class="kulakan-actions">
        <button type="button" class="kulakan-check-btn ${checked ? 'is-checked' : ''}" data-check-id="${escapeHtml(item.kulakan_id)}">
          ${checked ? '✓ Sudah' : 'Tandai Beli'}
        </button>
        <button type="button" class="btn-small btn-outline" data-edit-id="${escapeHtml(item.kulakan_id)}" title="Edit">
          <span class="icon-slot" data-icon="edit" data-size="14"></span>
          <span>Edit</span>
        </button>
        <button type="button" class="btn-small btn-outline" data-del-id="${escapeHtml(item.kulakan_id)}" title="Hapus" style="flex: 0 0 auto; padding: 6px 10px;">
          <span class="icon-slot" data-icon="trash" data-size="14"></span>
        </button>
      </div>
    </div>
  `;
}

// ============================================================
// FORM MODAL (TAMBAH / EDIT)
// ============================================================

function openFormModal(itemId) {
  const existing = itemId
    ? (state.get('kulakan') || []).find(k => String(k.kulakan_id) === String(itemId))
    : null;
  const isEdit = Boolean(existing);

  const defSatuan = existing?.satuan || 'Pcs';
  const satuanList = SATUAN_OPTIONS.includes(defSatuan)
    ? SATUAN_OPTIONS
    : [defSatuan, ...SATUAN_OPTIONS];

  const content = `
    <form id="kulakanForm" novalidate>
      <div class="form-field">
        <label for="kulNama">Nama Barang</label>
        <input type="text" id="kulNama" value="${escapeHtml(existing?.nama || '')}" placeholder="Contoh: Pupuk NPK" required autofocus>
      </div>

      <div class="grid-2">
        <div class="form-field">
          <label for="kulJumlah">Jumlah</label>
          <input type="number" inputmode="numeric" id="kulJumlah" value="${existing?.jumlah ?? 1}" min="1" required>
        </div>
        <div class="form-field">
          <label for="kulSatuan">Satuan</label>
          <select id="kulSatuan">
            ${satuanList.map(s => `<option value="${escapeHtml(s)}" ${s === defSatuan ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-field">
        <label for="kulDeskripsi">Catatan (opsional)</label>
        <textarea id="kulDeskripsi" rows="2" placeholder="Merk, ukuran, supplier, dll">${escapeHtml(existing?.deskripsi || '')}</textarea>
      </div>

      <div class="inv-form-error" id="kulakanFormError" hidden></div>
    </form>
  `;

  const modal = openModal({
    title: isEdit ? 'Edit Item Kulakan' : 'Tambah Item Kulakan',
    content,
    dismissible: true,
    actions: [
      { label: 'Batal', variant: 'outline', onClick: () => {} },
      { label: isEdit ? 'Simpan' : 'Tambah', variant: 'primary', onClick: () => handleSave(existing) }
    ]
  });

  if (!modal) return;
  activeModal = modal;
  setTimeout(() => modal.querySelector('#kulNama')?.focus(), 100);
}

async function handleSave(existing) {
  const modal = activeModal;
  if (!modal) return;

  const errEl = modal.querySelector('#kulakanFormError');
  const showErr = (msg) => {
    if (errEl) { errEl.textContent = msg; errEl.hidden = false; }
    toastError(msg);
  };

  const getVal = (id) => {
    const el = modal.querySelector('#' + id);
    return el ? el.value.trim() : '';
  };

  const nama = getVal('kulNama');
  const jumlah = Number(getVal('kulJumlah'));
  const satuan = getVal('kulSatuan') || 'Pcs';
  const deskripsi = getVal('kulDeskripsi');

  if (!nama) return showErr('Nama barang wajib diisi');
  if (!Number.isFinite(jumlah) || jumlah < 1) return showErr('Jumlah minimal 1');

  const item = {
    kulakan_id: existing?.kulakan_id || '',
    nama,
    jumlah,
    satuan,
    deskripsi,
    checked: existing?.checked || false
  };

  queue.enqueue('kulakan_upsert', { ops: [{ op: 'upsert', item }] });

  closeModal();
  activeModal = null;
  toastInfo('Menyimpan...');

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Sinkron gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Tersimpan di antrean. Akan disinkron saat online.');
    } else if (result.synced) {
      toastSuccess(existing ? 'Perubahan disimpan' : 'Item ditambahkan');
    }
  } catch (e) {
    toastError('Gagal menyimpan: ' + (e.message || e));
  }

  renderList();
}

// ============================================================
// TOGGLE CHECKED
// ============================================================

async function toggleChecked(itemId) {
  const item = (state.get('kulakan') || []).find(k => String(k.kulakan_id) === String(itemId));
  if (!item) return;

  const updated = { ...item, checked: !item.checked };

  // Optimistic update
  const all = state.get('kulakan') || [];
  state.set('kulakan', all.map(k => String(k.kulakan_id) === String(itemId) ? updated : k));

  queue.enqueue('kulakan_upsert', { ops: [{ op: 'upsert', item: updated }] });

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Sinkron gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Tersimpan di antrean.');
    } else if (result.synced) {
      toastSuccess(updated.checked ? 'Ditandai sudah dibeli' : 'Kembali ke daftar belanja');
    }
  } catch (e) {
    toastError('Gagal: ' + (e.message || e));
  }
}

// ============================================================
// DELETE
// ============================================================

async function deleteItem(itemId) {
  const item = (state.get('kulakan') || []).find(k => String(k.kulakan_id) === String(itemId));
  if (!item) return;

  const ok = await confirm({
    title: 'Hapus Item',
    message: `Hapus "${item.nama}" dari daftar kulakan?`,
    confirmLabel: 'Hapus',
    danger: true
  });
  if (!ok) return;

  queue.enqueue('kulakan_upsert', { ops: [{ op: 'delete', item: { kulakan_id: item.kulakan_id } }] });

  // Optimistic remove
  const all = state.get('kulakan') || [];
  state.set('kulakan', all.filter(k => String(k.kulakan_id) !== String(itemId)));

  toastInfo('Menghapus...');

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Sinkron gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Terhapus di antrean.');
    } else if (result.synced) {
      toastSuccess('Item dihapus');
    }
  } catch (e) {
    toastError('Gagal menghapus: ' + (e.message || e));
  }
}