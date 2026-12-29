// ============================================================
// INVENTORI — List, filter, form tambah/edit, kelola stok, mutasi
// ============================================================

import * as state from '../core/state.js';
import * as queue from '../core/queue.js';
import * as sync from './sync.js';
import { on } from '../core/events.js';
import {
  escapeHtml, formatRp, debounce,
  formatDateLong, formatTime
} from '../core/utils.js';
import { toastInfo, toastSuccess, toastError } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { confirm } from '../components/confirm.js';
import { emptyState } from '../components/emptyState.js';
import { badge } from '../components/badge.js';
import {
  CATEGORIES, SUBCATEGORIES, CATEGORY_PREFIX, WADAH_VALID,
  UNITS_VALID, GRADES_VALID, PENEMPATAN_VALID, CAHAYA_VALID, SIRAM_VALID
} from '../core/config.js';

const filter = {
  search: '',
  kategori: 'Semua',
  status: 'Aktif'
};

const PAGE_SIZE = 24;
let visibleLimit = PAGE_SIZE;
let wired = false;
let activeModal = null;
const failedImgSkus = new Set();

function stockPhotoHtml(sku, name, large = false) {
  const safeSku = escapeHtml(sku || '');
  const cls = large ? 'inv-detail-photo' : 'inv-thumb';
  if (!sku || failedImgSkus.has(sku)) {
    return `<div class="${cls} is-placeholder" aria-hidden="true">${escapeHtml((name || '?').slice(0, 1).toUpperCase())}</div>`;
  }
  return `<img class="${cls}" src="assets/stok/${safeSku}.webp" alt="${escapeHtml(name || sku)}" width="${large ? 320 : 56}" height="${large ? 320 : 56}" loading="lazy" decoding="async" data-sku-img="${safeSku}">`;
}

// ============================================================
// INIT
// ============================================================

export function init() {
  on('state:inventory', () => {
    if (isOnPage()) renderList();
  });

  on('state:stockMutations', () => {
    // no auto re-render — history hanya dibuka via modal
  });

  on('page:show', ({ page }) => {
    if (page === 'inventori') {
      const preset = state.get('inventoriFilterPreset');
      if (preset === 'kritis') {
        filter.status = 'Kritis';
        filter.kategori = 'Semua';
        state.clear('inventoriFilterPreset');
      }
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
  const page = document.getElementById('page-inventori');
  return page && page.classList.contains('active');
}

function wireOnce() {
  if (wired) return;
  wired = true;

  document.getElementById('inventoriAddBtn')?.addEventListener('click', () => {
    if (!state.isAdmin()) return toastError('Hanya admin yang dapat menambah barang');
    openFormModal(null);
  });

  const searchInput = document.getElementById('inventoriSearch');
  if (searchInput) {
    searchInput.addEventListener('input', debounce((e) => {
      filter.search = e.target.value.trim();
      visibleLimit = PAGE_SIZE;
      renderList();
    }, 180));
  }

  const root = document.getElementById('inventoriRoot');
  if (!root) return;

  // Placeholder fallback tanpa loop request ulang
  root.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG' && img.dataset.skuImg) {
      const sku = img.dataset.skuImg;
      failedImgSkus.add(sku);
      const ph = document.createElement('div');
      ph.className = img.className + ' is-placeholder';
      ph.textContent = (img.alt || '?').slice(0, 1).toUpperCase();
      img.replaceWith(ph);
    }
  }, true);

  root.addEventListener('click', (e) => {
    if (e.target.closest('#inventoriLoadMoreBtn')) {
      visibleLimit += PAGE_SIZE;
      renderList();
      return;
    }

    const katChip = e.target.closest('[data-kategori]');
    if (katChip) {
      filter.kategori = katChip.dataset.kategori;
      visibleLimit = PAGE_SIZE;
      renderChips();
      renderList();
      return;
    }

    const statusChip = e.target.closest('[data-status]');
    if (statusChip) {
      filter.status = statusChip.dataset.status;
      visibleLimit = PAGE_SIZE;
      renderChips();
      renderList();
      return;
    }

    const editBtn = e.target.closest('[data-edit-id]');
    if (editBtn) {
      if (!state.isAdmin()) return toastError('Hanya admin yang dapat mengedit');
      openFormModal(editBtn.dataset.editId);
      return;
    }

    const manageBtn = e.target.closest('[data-manage-id]');
    if (manageBtn) {
      if (!state.isAdmin()) return toastError('Hanya admin yang dapat mengelola stok');
      openStockMenu(manageBtn.dataset.manageId);
      return;
    }

    const toggleBtn = e.target.closest('[data-toggle-id]');
    if (toggleBtn) {
      if (!state.isAdmin()) return toastError('Hanya admin yang dapat mengubah status');
      toggleStatus(toggleBtn.dataset.toggleId);
      return;
    }

    const detailCard = e.target.closest('[data-detail-id]');
    if (detailCard) {
      openDetailSheet(detailCard.dataset.detailId);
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
  const katEl = document.getElementById('inventoriKategoriChips');
  if (katEl) {
    katEl.innerHTML = ['Semua', ...CATEGORIES].map(k => `
      <button type="button" class="filter-chip ${filter.kategori === k ? 'active' : ''}" data-kategori="${escapeHtml(k)}">
        ${escapeHtml(k)}
      </button>
    `).join('');
  }

  const statusEl = document.getElementById('inventoriStatusChips');
  if (statusEl) {
    const opts = [
      { value: 'Aktif', label: 'Aktif' },
      { value: 'Kritis', label: 'Habis / Menipis' },
      { value: 'Nonaktif', label: 'Nonaktif' },
      { value: 'Semua', label: 'Semua' }
    ];
    statusEl.innerHTML = opts.map(o => `
      <button type="button" class="filter-chip filter-chip-small ${filter.status === o.value ? 'active' : ''}" data-status="${o.value}">
        ${escapeHtml(o.label)}
      </button>
    `).join('');
  }
}

function renderList() {
  const listEl = document.getElementById('inventoriList');
  const countEl = document.getElementById('inventoriCount');
  const addBtn = document.getElementById('inventoriAddBtn');
  if (!listEl) return;

  const inventory = state.get('inventory') || [];
  const isAdmin = state.isAdmin();

  if (addBtn) addBtn.hidden = !isAdmin;

  const filtered = inventory.filter(item => {
    if (filter.status === 'Kritis') {
      if (item.status !== 'Aktif' || item.sku === 'TNM-CUSTOM' || Number(item.stok_minimum) <= 0 || Number(item.stok) > Number(item.stok_minimum)) return false;
    } else if (filter.status !== 'Semua' && item.status !== filter.status) return false;
    if (filter.kategori !== 'Semua' && item.kategori_utama !== filter.kategori) return false;
    if (filter.search) {
      const q = filter.search.toLowerCase();
      const haystack = [item.name, item.sku, item.varian, item.nama_resmi, item.alias_pencarian, item.subkategori, item.bahan_warna]
        .filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (countEl) {
    countEl.textContent = filtered.length === inventory.length
      ? `${inventory.length} produk`
      : `${filtered.length} dari ${inventory.length} produk`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = emptyState({
      icon: 'package',
      title: inventory.length === 0 ? 'Belum ada produk' : 'Tidak ada yang cocok',
      description: inventory.length === 0
        ? (isAdmin ? 'Klik "Tambah Barang" untuk memulai.' : 'Admin belum menambah produk.')
        : 'Ubah filter atau kata pencarian.'
    });
    return;
  }

  const visible = filtered.slice(0, visibleLimit);
  const remaining = filtered.length - visible.length;
  listEl.innerHTML = visible.map(item => renderCard(item, isAdmin)).join('') +
    (remaining > 0 ? `<button type="button" class="btn btn-outline btn-full inv-load-more" id="inventoriLoadMoreBtn">Muat lagi (${remaining} tersisa)</button>` : '');
}

function openDetailSheet(itemId) {
  const item = (state.get('inventory') || []).find(x => String(x.id) === String(itemId));
  if (!item) return;
  const isAdmin = state.isAdmin();
  const isFlex = item.harga_fleksibel === 'Ya' || item.sku === 'TNM-CUSTOM';
  const hasCare = [item.penempatan, item.kebutuhan_cahaya, item.penyiraman].some(v => v && v !== '-');

  const content = `
    <div class="inv-detail-top">
      ${stockPhotoHtml(item.sku, item.name, true)}
      <div class="inv-detail-head">
        <div class="inv-detail-name">${escapeHtml(item.name)}${item.varian && item.varian !== '-' ? ` · ${escapeHtml(item.varian)}` : ''}</div>
        ${item.nama_resmi && item.nama_resmi !== '-' ? `<div class="inv-detail-official">${escapeHtml(item.nama_resmi)}</div>` : ''}
        <div class="inv-card-sku">${escapeHtml(item.sku)}</div>
        <div class="inv-detail-price tabular-nums">${formatRp(item.harga_jual)} ${isFlex ? badge('Fleksibel', 'warning') : ''}</div>
        <div class="inv-detail-stock">Stok: <strong>${item.sku === 'TNM-CUSTOM' ? '∞' : item.stok}</strong> / min ${item.stok_minimum || 0} ${escapeHtml(item.satuan || '')}</div>
      </div>
    </div>
    <div class="inv-detail-specs">
      <div><span>Wadah</span><strong>${escapeHtml(item.wadah || '-')}</strong></div>
      <div><span>Ukuran</span><strong>${escapeHtml(item.ukuran || '-')}</strong></div>
      <div><span>Bahan / Warna</span><strong>${escapeHtml(item.bahan_warna || '-')}</strong></div>
      <div><span>Kondisi / Grade</span><strong>${escapeHtml(item.kondisi_grade || 'Reguler')}</strong></div>
    </div>
    ${hasCare ? `
      <div class="inv-detail-care">
        <div class="inv-stat-label" style="margin-bottom:4px;">Perawatan</div>
        <div>Penempatan: <strong>${escapeHtml(item.penempatan || '-')}</strong> · Cahaya: <strong>${escapeHtml(item.kebutuhan_cahaya || '-')}</strong> · Siram: <strong>${escapeHtml(item.penyiraman || '-')}</strong></div>
      </div>
    ` : ''}
    ${item.catatan && item.catatan !== '-' ? `<p class="inv-detail-note">${escapeHtml(item.catatan)}</p>` : ''}
  `;

  const actions = [
    { label: '+ Keranjang', variant: 'primary', onClick: () => { window.location.hash = '#/kasir'; } },
    { label: 'Catat Kulakan', variant: 'secondary', onClick: () => { window.location.hash = '#/kulakan'; } }
  ];
  if (isAdmin) {
    actions.push({ label: 'Edit', variant: 'outline', onClick: () => openFormModal(item.id) });
  }

  openModal({
    title: 'Detail Produk',
    content,
    dismissible: true,
    actions
  });
}

function renderCard(item, isAdmin) {
  const isLowStock = item.status === 'Aktif'
    && item.sku !== 'TNM-CUSTOM'
    && Number(item.stok) <= Number(item.stok_minimum)
    && Number(item.stok) > 0;

  const isCustom = item.sku === 'TNM-CUSTOM';

  const badges = [];
  if (item.kategori_utama) badges.push(badge(item.kategori_utama, 'neutral'));
  if (item.subkategori && item.subkategori !== 'Lainnya') badges.push(badge(item.subkategori, 'neutral'));
  if (item.wadah && item.wadah !== '-') badges.push(badge(item.wadah, 'info'));
  if (item.ukuran && item.ukuran !== '-') badges.push(badge(item.ukuran, 'neutral'));
  if (item.kondisi_grade && item.kondisi_grade !== 'Reguler') badges.push(badge(item.kondisi_grade, 'warning'));
  if (item.harga_fleksibel === 'Ya') badges.push(badge('Fleksibel', 'warning'));
  if (item.status === 'Nonaktif') badges.push(badge('Nonaktif', 'danger'));
  if (isLowStock) badges.push(badge('Menipis', 'warning'));
  if (isCustom) badges.push(badge('Tanpa stok', 'info'));

  return `
    <div class="inv-card" data-detail-id="${escapeHtml(item.id)}">
      <div class="inv-card-top">
        ${stockPhotoHtml(item.sku, item.name, false)}
        <div class="inv-card-head">
          <div class="inv-card-title">
            <strong>${escapeHtml(item.name)}</strong>
            ${item.varian && item.varian !== '-' ? `<span class="text-secondary"> · ${escapeHtml(item.varian)}</span>` : ''}
          </div>
          <div class="inv-card-sku">${escapeHtml(item.sku || '-')}</div>
        </div>
      </div>
      <div class="inv-card-badges">${badges.join('')}</div>
      <div class="inv-card-stats">
        <div class="inv-stat">
          <div class="inv-stat-label">Harga</div>
          <div class="inv-stat-value">${formatRp(item.harga_jual)}</div>
        </div>
        <div class="inv-stat ${isLowStock ? 'is-warning' : ''}">
          <div class="inv-stat-label">Stok</div>
          <div class="inv-stat-value">${isCustom ? '∞' : item.stok} ${escapeHtml(item.satuan || '')}</div>
        </div>
        <div class="inv-stat">
          <div class="inv-stat-label">Min.</div>
          <div class="inv-stat-value">${item.stok_minimum || 0}</div>
        </div>
      </div>
      ${isAdmin ? `
        <div class="inv-card-actions">
          ${!isCustom ? `
            <button type="button" class="btn-small btn-secondary" data-manage-id="${escapeHtml(item.id)}">
              <span class="icon-slot" data-icon="package" data-size="14"></span>
              <span>Stok</span>
            </button>
          ` : ''}
          <button type="button" class="btn-small btn-outline" data-edit-id="${escapeHtml(item.id)}">
            <span class="icon-slot" data-icon="edit" data-size="14"></span>
            <span>Edit</span>
          </button>
          <button type="button" class="btn-small btn-outline" data-toggle-id="${escapeHtml(item.id)}">
            <span class="icon-slot" data-icon="${item.status === 'Aktif' ? 'archive' : 'archive-restore'}" data-size="14"></span>
            <span>${item.status === 'Aktif' ? 'Arsipkan' : 'Aktifkan'}</span>
          </button>
        </div>
      ` : ''}
    </div>
  `;
}

// ============================================================
// FORM MODAL (TAMBAH / EDIT)
// ============================================================

function openFormModal(itemId) {
  const existing = itemId
    ? (state.get('inventory') || []).find(x => String(x.id) === String(itemId))
    : null;
  const isEdit = Boolean(existing);
  const defCat = existing?.kategori_utama || 'Tanaman Hias';
  const defSku = existing?.sku || (CATEGORY_PREFIX[defCat] + '-');

  const content = `
    <form id="invForm" novalidate>
      <div class="form-field">
        <label for="invKategori">Kategori</label>
        <select id="invKategori">
          ${CATEGORIES.map(c => `<option value="${escapeHtml(c)}" ${c === defCat ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
        </select>
      </div>

      <div class="form-field">
        <label for="invNama">Nama Tampil</label>
        <input type="text" id="invNama" value="${escapeHtml(existing?.name || '')}" placeholder="Contoh: Monstera" required>
      </div>

      <div class="grid-2">
        <div class="form-field">
          <label for="invVarian">Varian</label>
          <input type="text" id="invVarian" value="${escapeHtml(existing && existing.varian !== '-' ? existing.varian : '')}" placeholder="Warna/jenis, atau -">
        </div>
        <div class="form-field">
          <label for="invNamaResmi">Nama Resmi</label>
          <input type="text" id="invNamaResmi" value="${escapeHtml(existing && existing.nama_resmi !== '-' ? existing.nama_resmi : '')}" placeholder="Opsional">
        </div>
      </div>

      <div class="form-field" id="invWadahField">
        <label for="invWadah">Wadah</label>
        <select id="invWadah">
          ${WADAH_VALID.map(w => `<option value="${escapeHtml(w)}" ${w === (existing?.wadah || 'Polibag') ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}
        </select>
      </div>

      <div class="grid-2">
        <div class="form-field" id="invUkuranField">
          <label for="invUkuran">Ukuran</label>
          <input type="text" id="invUkuran" value="${escapeHtml(existing && existing.ukuran !== '-' ? existing.ukuran : '')}" placeholder="S / M / L, D30 cm, dll">
        </div>
        <div class="form-field">
          <label for="invSku">SKU</label>
          <input type="text" id="invSku" value="${escapeHtml(defSku)}" placeholder="PREFIX-KODE" required>
        </div>
      </div>

      <div class="grid-2">
        <div class="form-field">
          <label for="invHarga">Harga Jual (Rp)</label>
          <input type="number" inputmode="numeric" id="invHarga" value="${existing?.harga_jual ?? ''}" min="0" required>
        </div>
        <div class="form-field">
          <label for="invHargaFleksibel">Harga Fleksibel</label>
          <select id="invHargaFleksibel">
            <option value="Tidak" ${existing?.harga_fleksibel !== 'Ya' ? 'selected' : ''}>Tidak</option>
            <option value="Ya" ${existing?.harga_fleksibel === 'Ya' ? 'selected' : ''}>Ya</option>
          </select>
        </div>
      </div>

      <div class="grid-2">
        <div class="form-field">
          <label for="invHpp">HPP (Rp)</label>
          <input type="number" inputmode="numeric" id="invHpp" value="${existing?.hpp ?? 0}" min="0">
        </div>
        <div class="form-field">
          <label for="invSatuan">Satuan</label>
          <select id="invSatuan">
            ${UNITS_VALID.map(u => `<option value="${escapeHtml(u)}" ${u === (existing?.satuan || 'Polibag') ? 'selected' : ''}>${escapeHtml(u)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="grid-2">
        <div class="form-field">
          <label for="invStok">Stok</label>
          <input type="number" inputmode="numeric" id="invStok" value="${existing?.stok ?? 0}" min="0" required>
        </div>
        <div class="form-field">
          <label for="invStokMin">Stok Minimum</label>
          <input type="number" inputmode="numeric" id="invStokMin" value="${existing?.stok_minimum ?? 0}" min="0">
        </div>
      </div>

      <div class="grid-2">
        <div class="form-field">
          <label for="invSubkategori">Subkategori</label>
          <select id="invSubkategori">
            ${SUBCATEGORIES.map(s => `<option value="${escapeHtml(s)}" ${s === (existing?.subkategori || 'Lainnya') ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label for="invGrade">Kondisi / Grade</label>
          <select id="invGrade">
            ${GRADES_VALID.map(g => `<option value="${escapeHtml(g)}" ${g === (existing?.kondisi_grade || 'Reguler') ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-field">
        <label for="invAlias">Alias Pencarian (nama lama / typo umum)</label>
        <input type="text" id="invAlias" value="${escapeHtml(existing && existing.alias_pencarian !== '-' ? existing.alias_pencarian : '')}" placeholder="Pisahkan dengan titik koma ;">
      </div>

      <div id="invPlantFields">
        <div class="grid-2">
          <div class="form-field">
            <label for="invPenempatan">Penempatan</label>
            <select id="invPenempatan">
              ${PENEMPATAN_VALID.map(p => `<option value="${escapeHtml(p)}" ${p === (existing?.penempatan || '-') ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="invCahaya">Cahaya</label>
            <select id="invCahaya">
              ${CAHAYA_VALID.map(c => `<option value="${escapeHtml(c)}" ${c === (existing?.kebutuhan_cahaya || '-') ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-field">
          <label for="invSiram">Penyiraman</label>
          <select id="invSiram">
            ${SIRAM_VALID.map(s => `<option value="${escapeHtml(s)}" ${s === (existing?.penyiraman || '-') ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="form-field" id="invBahanField">
        <label for="invBahanWarna">Bahan / Warna</label>
        <input type="text" id="invBahanWarna" value="${escapeHtml(existing && existing.bahan_warna !== '-' ? existing.bahan_warna : '')}" placeholder="Contoh: Plastik · Hitam / Terakota">
      </div>

      <div class="form-field">
        <label for="invCatatan">Catatan</label>
        <input type="text" id="invCatatan" value="${escapeHtml(existing && existing.catatan !== '-' ? existing.catatan : '')}" placeholder="Tips rawat / detail singkat">
      </div>

      ${isEdit ? `
        <div class="form-field">
          <label for="invStatus">Status</label>
          <select id="invStatus">
            <option value="Aktif" ${existing?.status !== 'Nonaktif' ? 'selected' : ''}>Aktif</option>
            <option value="Nonaktif" ${existing?.status === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
          </select>
        </div>
      ` : ''}

      <div class="inv-form-error" id="invFormError" hidden></div>
    </form>
  `;

  const modal = openModal({
    title: isEdit ? 'Edit Barang' : 'Tambah Barang',
    content,
    dismissible: true,
    actions: [
      { label: 'Batal', variant: 'outline', onClick: () => {} },
      { label: isEdit ? 'Simpan Perubahan' : 'Tambah', variant: 'primary', onClick: () => handleSave(existing) }
    ]
  });

  if (!modal) return;
  activeModal = modal;

  const katSelect = modal.querySelector('#invKategori');
  const skuInput = modal.querySelector('#invSku');
  const wadahField = modal.querySelector('#invWadahField');
  const ukuranField = modal.querySelector('#invUkuranField');
  const wadahSelect = modal.querySelector('#invWadah');

  const plantFields = modal.querySelector('#invPlantFields');
  const bahanField = modal.querySelector('#invBahanField');

  const applyKategoriRules = () => {
    const cat = katSelect.value;
    const isPlant = ['Tanaman Hias', 'Bibit Buah / Sayur'].includes(cat);
    const needsUkuran = ['Tanaman Hias', 'Bibit Buah / Sayur', 'Pot & Wadah', 'Media & Pupuk', 'Aksesori'].includes(cat);
    wadahField.hidden = !isPlant;
    ukuranField.hidden = !needsUkuran;
    if (plantFields) plantFields.hidden = !isPlant;
    if (bahanField) bahanField.hidden = isPlant;
    if (!isPlant) wadahSelect.value = '-';
  };

  const applySkuPrefix = () => {
    const cat = katSelect.value;
    const newPrefix = CATEGORY_PREFIX[cat] + '-';
    const cur = skuInput.value.trim().toUpperCase();
    if (!cur) {
      skuInput.value = newPrefix;
      return;
    }
    const known = Object.values(CATEGORY_PREFIX).map(p => p + '-');
    const oldPrefix = known.find(p => cur.startsWith(p));
    if (oldPrefix) skuInput.value = newPrefix + cur.slice(oldPrefix.length);
    else skuInput.value = newPrefix + cur;
  };

  katSelect.addEventListener('change', () => {
    applyKategoriRules();
    applySkuPrefix();
  });

  applyKategoriRules();
}

async function handleSave(existing) {
  const modal = activeModal;
  if (!modal) return;

  const errorEl = modal.querySelector('#invFormError');
  const showErr = (msg) => {
    if (errorEl) {
      errorEl.textContent = msg;
      errorEl.hidden = false;
    }
    toastError(msg);
  };

  const getVal = (id) => {
    const el = modal.querySelector('#' + id);
    return el ? el.value.trim() : '';
  };

  const kategori = getVal('invKategori');
  const nama = getVal('invNama');
  const varian = getVal('invVarian') || '-';
  const nama_resmi = getVal('invNamaResmi') || '-';
  const wadah = getVal('invWadah') || '-';
  const ukuran = getVal('invUkuran') || '-';
  const sku = getVal('invSku').toUpperCase();
  const harga_jual = Number(getVal('invHarga'));
  const harga_fleksibel = getVal('invHargaFleksibel');
  const hpp = Number(getVal('invHpp')) || 0;
  const stok = Number(getVal('invStok'));
  const stok_minimum = Number(getVal('invStokMin')) || 0;
  const satuan = getVal('invSatuan');
  const status = existing ? getVal('invStatus') : 'Aktif';

  if (!nama) return showErr('Nama wajib diisi');
  if (!CATEGORY_PREFIX[kategori]) return showErr('Kategori tidak valid');
  if (!sku.startsWith(CATEGORY_PREFIX[kategori] + '-')) {
    return showErr(`SKU harus diawali ${CATEGORY_PREFIX[kategori]}-`);
  }
  if (!Number.isFinite(harga_jual) || harga_jual < 0) return showErr('Harga jual tidak valid');
  if (!Number.isFinite(stok) || stok < 0) return showErr('Stok tidak valid');
  if (!Number.isFinite(stok_minimum) || stok_minimum < 0) return showErr('Stok minimum tidak valid');

  const item = {
    id: existing?.id || '',
    sku,
    name: nama,
    varian,
    nama_resmi,
    alias_pencarian: getVal('invAlias') || '-',
    kategori_utama: kategori,
    subkategori: getVal('invSubkategori') || 'Lainnya',
    wadah,
    ukuran,
    kondisi_grade: getVal('invGrade') || 'Reguler',
    harga_jual,
    harga_fleksibel,
    hpp,
    stok,
    stok_minimum,
    satuan,
    penempatan: ['Tanaman Hias', 'Bibit Buah / Sayur'].includes(kategori) ? (getVal('invPenempatan') || '-') : '-',
    kebutuhan_cahaya: ['Tanaman Hias', 'Bibit Buah / Sayur'].includes(kategori) ? (getVal('invCahaya') || '-') : '-',
    penyiraman: ['Tanaman Hias', 'Bibit Buah / Sayur'].includes(kategori) ? (getVal('invSiram') || '-') : '-',
    bahan_warna: ['Tanaman Hias', 'Bibit Buah / Sayur'].includes(kategori) ? '-' : (getVal('invBahanWarna') || '-'),
    catatan: getVal('invCatatan') || '-',
    status
  };

  queue.enqueue('inventory_upsert', { ops: [{ op: 'upsert', item }] });

  closeModal();
  activeModal = null;
  toastInfo('Menyimpan...');

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Sinkron gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Tersimpan di antrean. Akan disinkron saat online.');
    } else if (result.skipped === 'in-progress') {
      toastInfo('Perubahan akan tersinkron otomatis.');
    } else if (result.synced) {
      toastSuccess(existing ? 'Perubahan disimpan' : 'Barang ditambahkan');
    }
  } catch (e) {
    toastError('Gagal menyimpan: ' + (e.message || e));
  }

  renderList();
}

// ============================================================
// TOGGLE STATUS
// ============================================================

async function toggleStatus(itemId) {
  const item = (state.get('inventory') || []).find(x => String(x.id) === String(itemId));
  if (!item) return;

  const activating = item.status === 'Nonaktif';
  const ok = await confirm({
    title: activating ? 'Aktifkan Barang' : 'Arsipkan Barang',
    message: activating
      ? `Aktifkan kembali "${item.name}"?`
      : `Arsipkan "${item.name}"? Barang tetap tersimpan tapi tidak muncul di daftar aktif.`,
    confirmLabel: activating ? 'Aktifkan' : 'Arsipkan',
    danger: !activating
  });
  if (!ok) return;

  const updated = { ...item, status: activating ? 'Aktif' : 'Nonaktif' };
  queue.enqueue('inventory_upsert', { ops: [{ op: 'upsert', item: updated }] });

  toastInfo(activating ? 'Mengaktifkan...' : 'Mengarsipkan...');

  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Tersimpan di antrean.');
    } else if (result.synced) {
      toastSuccess(activating ? 'Barang diaktifkan' : 'Barang diarsipkan');
    }
  } catch (e) {
    toastError('Gagal: ' + (e.message || e));
  }

  renderList();
}

// ============================================================
// STOCK MENU — Barang Masuk / Opname / Layu-Mati / Riwayat
// ============================================================

function openStockMenu(itemId) {
  const item = (state.get('inventory') || []).find(x => String(x.id) === String(itemId));
  if (!item) return;

  if (item.sku === 'TNM-CUSTOM') {
    return toastError('Tanaman Khusus tidak memiliki stok');
  }

  const content = `
    <div class="stock-menu-summary">
      <div class="stock-menu-title">
        <strong>${escapeHtml(item.name)}</strong>
        ${item.varian && item.varian !== '-' ? ` · ${escapeHtml(item.varian)}` : ''}
      </div>
      <div class="stock-menu-sub">${escapeHtml(item.sku)}</div>
      <div class="stock-menu-stats">
        <div>
          <div class="inv-stat-label">Stok Saat Ini</div>
          <div class="inv-stat-value">${item.stok} ${escapeHtml(item.satuan || '')}</div>
        </div>
        <div>
          <div class="inv-stat-label">HPP</div>
          <div class="inv-stat-value">${formatRp(item.hpp || 0)}</div>
        </div>
        <div>
          <div class="inv-stat-label">Harga Jual</div>
          <div class="inv-stat-value">${formatRp(item.harga_jual)}</div>
        </div>
      </div>
    </div>

    <div class="stock-menu-actions">
      <button type="button" class="stock-action-btn" data-stock-action="masuk">
        <span class="icon-slot" data-icon="arrow-down-circle" data-size="24"></span>
        <div>
          <strong>Barang Masuk</strong>
          <small>Tambah stok + update HPP</small>
        </div>
      </button>
      <button type="button" class="stock-action-btn" data-stock-action="opname">
        <span class="icon-slot" data-icon="clipboard" data-size="24"></span>
        <div>
          <strong>Stok Opname</strong>
          <small>Hitung ulang stok fisik</small>
        </div>
      </button>
      <button type="button" class="stock-action-btn" data-stock-action="layu">
        <span class="icon-slot" data-icon="alert-triangle" data-size="24"></span>
        <div>
          <strong>Catat Layu / Mati</strong>
          <small>Kurangi stok dengan alasan</small>
        </div>
      </button>
      <button type="button" class="stock-action-btn" data-stock-action="history">
        <span class="icon-slot" data-icon="history" data-size="24"></span>
        <div>
          <strong>Riwayat Mutasi</strong>
          <small>Lihat semua perubahan stok</small>
        </div>
      </button>
    </div>
  `;

  const modal = openModal({
    title: 'Kelola Stok',
    content,
    dismissible: true,
    actions: [
      { label: 'Tutup', variant: 'outline', onClick: () => {} }
    ]
  });
  if (!modal) return;

  modal.querySelectorAll('[data-stock-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.stockAction;
      closeModal();
      if (action === 'masuk') openStockInModal(item);
      else if (action === 'opname') openOpnameModal(item);
      else if (action === 'layu') openWiltModal(item);
      else if (action === 'history') openMutationHistoryModal(item);
    });
  });
}

// ============================================================
// BARANG MASUK
// ============================================================

function openStockInModal(item) {
  const content = `
    <div class="stock-menu-summary">
      <div class="stock-menu-title"><strong>${escapeHtml(item.name)}</strong></div>
      <div class="stock-menu-sub">Stok saat ini: <strong>${item.stok} ${escapeHtml(item.satuan || '')}</strong></div>
    </div>

    <form id="stockInForm" novalidate>
      <div class="grid-2">
        <div class="form-field">
          <label for="siQty">Jumlah Masuk</label>
          <input type="number" inputmode="numeric" id="siQty" min="1" value="1" required>
        </div>
        <div class="form-field">
          <label for="siHpp">Harga Beli / Unit (Rp)</label>
          <input type="number" inputmode="numeric" id="siHpp" min="0" value="${item.hpp || 0}" required>
        </div>
      </div>
      <div class="form-field">
        <label for="siNote">Catatan (opsional)</label>
        <input type="text" id="siNote" placeholder="Supplier, tanggal beli, dll">
      </div>
      <div class="inv-form-error" id="siError" hidden></div>
    </form>
  `;

  const modal = openModal({
    title: 'Barang Masuk',
    content,
    dismissible: true,
    actions: [
      { label: 'Batal', variant: 'outline', onClick: () => {} },
      { label: 'Tambah Stok', variant: 'primary', onClick: () => submitStockIn(item) }
    ]
  });
  if (!modal) return;
  activeModal = modal;
  setTimeout(() => modal.querySelector('#siQty')?.select(), 100);
}

async function submitStockIn(item) {
  const modal = activeModal;
  if (!modal) return;
  const errEl = modal.querySelector('#siError');
  const showErr = (m) => { if (errEl) { errEl.textContent = m; errEl.hidden = false; } toastError(m); };

  const qty = Number(modal.querySelector('#siQty')?.value);
  const hpp = Number(modal.querySelector('#siHpp')?.value);
  const note = modal.querySelector('#siNote')?.value.trim() || '';

  if (!Number.isFinite(qty) || qty <= 0) return showErr('Jumlah harus lebih dari 0');
  if (!Number.isFinite(hpp) || hpp < 0) return showErr('Harga beli tidak valid');

  await submitMutation({
    variant_id: item.id,
    delta: qty,
    reason: 'barang_masuk',
    ref_id: 'in_' + Date.now(),
    note: note,
    hpp: hpp
  });

  closeModal();
  activeModal = null;
  await runPostMutation(`Barang masuk +${qty}`);
}

// ============================================================
// STOK OPNAME
// ============================================================

function openOpnameModal(item) {
  const content = `
    <div class="stock-menu-summary">
      <div class="stock-menu-title"><strong>${escapeHtml(item.name)}</strong></div>
      <div class="stock-menu-sub">Stok sistem: <strong>${item.stok} ${escapeHtml(item.satuan || '')}</strong></div>
    </div>

    <form id="opnameForm" novalidate>
      <div class="form-field">
        <label for="opFisik">Stok Fisik (hasil hitung)</label>
        <input type="number" inputmode="numeric" id="opFisik" min="0" value="${item.stok}" required>
      </div>
      <div class="opname-preview" id="opnamePreview"></div>
      <div class="form-field">
        <label for="opNote">Catatan (opsional)</label>
        <input type="text" id="opNote" placeholder="Alasan selisih, mis. salah hitung">
      </div>
      <div class="inv-form-error" id="opError" hidden></div>
    </form>
  `;

  const modal = openModal({
    title: 'Stok Opname',
    content,
    dismissible: true,
    actions: [
      { label: 'Batal', variant: 'outline', onClick: () => {} },
      { label: 'Simpan Opname', variant: 'primary', onClick: () => submitOpname(item) }
    ]
  });
  if (!modal) return;
  activeModal = modal;

  const input = modal.querySelector('#opFisik');
  const previewEl = modal.querySelector('#opnamePreview');

  const updatePreview = () => {
    const fisik = Number(input.value);
    if (!Number.isFinite(fisik)) {
      previewEl.innerHTML = '';
      return;
    }
    const delta = fisik - item.stok;
    const sign = delta > 0 ? '+' : '';
    const cls = delta > 0 ? 'positive' : delta < 0 ? 'negative' : 'zero';
    previewEl.innerHTML = `
      <div>Stok sistem: <strong>${item.stok}</strong></div>
      <div>Stok fisik: <strong>${fisik}</strong></div>
      <div>Selisih: <strong class="delta-${cls}">${sign}${delta}</strong></div>
      ${delta === 0 ? '<div class="opname-ok">✓ Stok sudah sesuai</div>' : ''}
    `;
  };

  input.addEventListener('input', updatePreview);
  updatePreview();
  setTimeout(() => input.select(), 100);
}

async function submitOpname(item) {
  const modal = activeModal;
  if (!modal) return;
  const errEl = modal.querySelector('#opError');
  const showErr = (m) => { if (errEl) { errEl.textContent = m; errEl.hidden = false; } toastError(m); };

  const fisik = Number(modal.querySelector('#opFisik')?.value);
  const note = modal.querySelector('#opNote')?.value.trim() || '';

  if (!Number.isFinite(fisik) || fisik < 0) return showErr('Stok fisik tidak valid');
  const delta = fisik - item.stok;
  if (delta === 0) {
    return showErr('Tidak ada perubahan. Stok sudah sesuai.');
  }

  await submitMutation({
    variant_id: item.id,
    delta: delta,
    reason: 'opname',
    ref_id: 'op_' + Date.now(),
    note: note || ('Selisih opname: ' + (delta > 0 ? '+' : '') + delta)
  });

  closeModal();
  activeModal = null;
  await runPostMutation(`Opname: ${delta > 0 ? '+' : ''}${delta}`);
}

// ============================================================
// CATAT LAYU / MATI
// ============================================================

function openWiltModal(item) {
  if (item.stok <= 0) {
    return toastError('Stok sudah 0 — tidak ada yang bisa dicatat');
  }

  const content = `
    <div class="stock-menu-summary">
      <div class="stock-menu-title"><strong>${escapeHtml(item.name)}</strong></div>
      <div class="stock-menu-sub">Stok saat ini: <strong>${item.stok} ${escapeHtml(item.satuan || '')}</strong></div>
    </div>

    <form id="wiltForm" novalidate>
      <div class="grid-2">
        <div class="form-field">
          <label for="wJenis">Jenis</label>
          <select id="wJenis">
            <option value="layu">Layu</option>
            <option value="mati">Mati</option>
          </select>
        </div>
        <div class="form-field">
          <label for="wQty">Jumlah</label>
          <input type="number" inputmode="numeric" id="wQty" min="1" max="${item.stok}" value="1" required>
        </div>
      </div>
      <div class="form-field">
        <label for="wNote">Catatan (opsional)</label>
        <input type="text" id="wNote" placeholder="Penyebab, kondisi, dll">
      </div>
      <div class="inv-form-error" id="wError" hidden></div>
    </form>
  `;

  const modal = openModal({
    title: 'Catat Layu / Mati',
    content,
    dismissible: true,
    actions: [
      { label: 'Batal', variant: 'outline', onClick: () => {} },
      { label: 'Catat', variant: 'danger', onClick: () => submitWilt(item) }
    ]
  });
  if (!modal) return;
  activeModal = modal;
}

async function submitWilt(item) {
  const modal = activeModal;
  if (!modal) return;
  const errEl = modal.querySelector('#wError');
  const showErr = (m) => { if (errEl) { errEl.textContent = m; errEl.hidden = false; } toastError(m); };

  const jenis = modal.querySelector('#wJenis')?.value || 'layu';
  const qty = Number(modal.querySelector('#wQty')?.value);
  const note = modal.querySelector('#wNote')?.value.trim() || '';

  if (!Number.isFinite(qty) || qty <= 0) return showErr('Jumlah tidak valid');
  if (qty > item.stok) return showErr(`Stok tidak cukup (sisa ${item.stok})`);

  await submitMutation({
    variant_id: item.id,
    delta: -qty,
    reason: jenis,
    ref_id: jenis + '_' + Date.now(),
    note: note || `${qty} ${item.satuan || ''} ${jenis}`
  });

  closeModal();
  activeModal = null;
  await runPostMutation(`Catat ${jenis}: -${qty}`);
}

// ============================================================
// RIWAYAT MUTASI
// ============================================================

function openMutationHistoryModal(item) {
  const all = state.get('stockMutations') || [];
  const list = all
    .filter(m => String(m.variant_id) === String(item.id))
    .sort((a, b) => new Date(b.iso_date).getTime() - new Date(a.iso_date).getTime());

  const REASON_LABEL = {
    barang_masuk: 'Barang Masuk',
    transaksi: 'Penjualan',
    opname: 'Opname',
    layu: 'Layu',
    mati: 'Mati',
    void: 'Void',
    koreksi: 'Koreksi'
  };

  const content = list.length === 0
    ? `<div class="empty-state">
        <div class="empty-state-title">Belum ada mutasi</div>
        <div class="empty-state-desc">Riwayat perubahan stok untuk ${escapeHtml(item.name)} akan muncul di sini.</div>
      </div>`
    : `<div class="mut-list">
        ${list.map(m => {
          const isPos = Number(m.delta) > 0;
          const sign = isPos ? '+' : '';
          const reasonLabel = REASON_LABEL[m.reason] || m.reason;
          const d = new Date(m.iso_date);
          const timeStr = isNaN(d.getTime()) ? m.iso_date : `${formatDateLong(d)} · ${formatTime(d)}`;
          return `
            <div class="mut-item">
              <div class="mut-head">
                <strong class="mut-delta ${isPos ? 'positive' : 'negative'}">${sign}${m.delta}</strong>
                <span class="badge badge-neutral">${escapeHtml(reasonLabel)}</span>
              </div>
              <div class="mut-meta">${escapeHtml(timeStr)}</div>
              ${m.actor ? `<div class="mut-meta">oleh ${escapeHtml(m.actor)}</div>` : ''}
              ${m.note ? `<div class="mut-note">${escapeHtml(m.note)}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>`;

  openModal({
    title: `Riwayat Mutasi — ${item.name}`,
    content,
    dismissible: true,
    actions: [
      { label: 'Tutup', variant: 'outline', onClick: () => {} }
    ]
  });
}

// ============================================================
// SHARED: SUBMIT MUTATION
// ============================================================

async function submitMutation(payload) {
  queue.enqueue('inventory_stock_mutation', payload);
  toastInfo('Menyimpan...');
}

async function runPostMutation(successLabel) {
  try {
    const result = await sync.doSync();
    if (result.error) {
      toastError('Sinkron gagal: ' + result.error.message);
    } else if (result.skipped === 'offline') {
      toastInfo('Tersimpan di antrean. Akan disinkron saat online.');
    } else if (result.skipped === 'in-progress') {
      toastInfo('Perubahan akan tersinkron otomatis.');
    } else if (result.synced) {
      toastSuccess(successLabel);
    }
  } catch (e) {
    toastError('Gagal: ' + (e.message || e));
  }
  renderList();
}