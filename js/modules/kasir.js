// ============================================================
// KASIR — POS: grid produk, keranjang, diskon, bayar, checkout, struk
// ============================================================

import * as state from '../core/state.js';
import * as queue from '../core/queue.js';
import * as sync from './sync.js';
import * as storage from '../core/storage.js';
import * as api from '../core/api.js';
import { on } from '../core/events.js';
import {
  escapeHtml, formatRp, createUniqueId,
  formatDateLong, formatTime, formatDateKey, normalizeWaPhone,
  normalizeSearch, formatWaktuBersih, printReceipt
} from '../core/utils.js';
import { STORE_WA_NUMBER, CATEGORIES } from '../core/config.js';
import { toastInfo, toastSuccess, toastError } from '../components/toast.js';
import { emptyState } from '../components/emptyState.js';
import { renderIcon } from '../components/icon.js';
import { openModal, closeModal } from '../components/modal.js';


const CART_KEY = 'kasirCart';
const BEST_SELLER_LIMIT = 8;

let cart = [];
let paymentMethod = 'Tunai';
let diskon = 0;
let cashReceived = 0;
let customerName = '';
let customerWa = '';
let customerEmail = '';
let selectedKategori = 'Semua';
let wired = false;
let searchQuery = '';
let lastTx = null;

// ============================================================
// INIT
// ============================================================

export function init() {
  cart = storage.get(CART_KEY, []);
  if (!Array.isArray(cart)) cart = [];

  on('state:inventory', () => {
    if (isOnPage()) {
      renderProducts();
      renderCart();
    }
  });

  on('state:transactions', () => {
    if (isOnPage()) renderQuickItems();
  });

  on('page:show', ({ page }) => {
    if (page === 'kasir') {
      wireOnce();
      renderAll();
    } else {
      closeCart();
    }
  });

  if (isOnPage()) {
    wireOnce();
    renderAll();
  }
}

function isOnPage() {
  const page = document.getElementById('page-kasir');
  return page && page.classList.contains('active');
}

function wireOnce() {
  if (wired) return;
  wired = true;

  document.getElementById('kasirSearch')?.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim();
    renderProducts();
  });

  document.getElementById('kasirCartToggle')?.addEventListener('click', openCart);
  document.getElementById('kasirCartClose')?.addEventListener('click', closeCart);
  document.getElementById('kasirCartBackdrop')?.addEventListener('click', closeCart);

  document.getElementById('kasirDiskon')?.addEventListener('input', (e) => {
    diskon = Math.max(0, Number(e.target.value) || 0);
    updateTotals();
  });

  document.getElementById('kasirPaymentMethod')?.addEventListener('change', (e) => {
    paymentMethod = e.target.value;
    updateTotals();
  });

  document.getElementById('kasirCashReceived')?.addEventListener('input', (e) => {
    cashReceived = Math.max(0, Number(e.target.value) || 0);
    updateTotals();
  });

  document.getElementById('kasirCustomerName')?.addEventListener('input', (e) => {
    customerName = e.target.value;
  });

  document.getElementById('kasirPayMethods')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pay]');
    if (!btn) return;
    paymentMethod = btn.dataset.pay;
    document.querySelectorAll('#kasirPayMethods .kasir-pay-btn').forEach(b => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    const sel = document.getElementById('kasirPaymentMethod');
    if (sel) sel.value = paymentMethod;
    updateTotals();
  });

  document.getElementById('kasirCustomerWa')?.addEventListener('input', (e) => {
    customerWa = e.target.value.trim();
  });

  document.getElementById('kasirCustomerEmail')?.addEventListener('input', (e) => {
    customerEmail = e.target.value.trim();
  });

  document.getElementById('kasirCheckoutBtn')?.addEventListener('click', checkout);

  document.getElementById('kasirRoot')?.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-kasir-kat]');
    if (chip) {
      selectedKategori = chip.dataset.kasirKat;
      renderKategoriChips();
      renderProducts();
      return;
    }
    const card = e.target.closest('[data-product-id]');
    if (card) addToCartById(card.dataset.productId);
  });

  document.getElementById('kasirCartItems')?.addEventListener('click', (e) => {
    const qtyBtn = e.target.closest('[data-qty-change]');
    if (qtyBtn) {
      changeQty(Number(qtyBtn.dataset.itemIdx), Number(qtyBtn.dataset.qtyChange));
      return;
    }
    const removeBtn = e.target.closest('[data-remove-idx]');
    if (removeBtn) {
      removeFromCart(Number(removeBtn.dataset.removeIdx));
    }
  });

  document.getElementById('kasirCartItems')?.addEventListener('input', (e) => {
    const priceInput = e.target.closest('[data-price-idx]');
    if (!priceInput) return;
    const idx = Number(priceInput.dataset.priceIdx);
    if (!cart[idx]) return;
    cart[idx].price = Math.max(0, Number(priceInput.value) || 0);
    saveCart();
    updateTotals();
  });
}

// ============================================================
// RENDER
// ============================================================

function renderAll() {
  renderKategoriChips();
  renderProducts();
  renderQuickItems();
  renderCart();
  updateTotals();
}

function renderKategoriChips() {
  const el = document.getElementById('kasirKategoriChips');
  if (!el) return;
  el.innerHTML = ['Semua', ...CATEGORIES].map(k => `
    <button type="button" class="filter-chip ${selectedKategori === k ? 'active' : ''}" data-kasir-kat="${escapeHtml(k)}">
      ${escapeHtml(k)}
    </button>
  `).join('');
}

function renderProducts() {
  const grid = document.getElementById('kasirProductGrid');
  if (!grid) return;

  const inventory = state.get('inventory') || [];
  const active = inventory.filter(i =>
    i.status === 'Aktif' &&
    (i.sku === 'TNM-CUSTOM' || Number(i.stok) > 0)
  );

  const filtered = active.filter(i => {
    if (selectedKategori !== 'Semua' && i.kategori_utama !== selectedKategori) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return [i.name, i.sku, i.varian, i.nama_resmi, i.alias_pencarian, i.subkategori]
        .filter(Boolean).join(' ').toLowerCase().includes(q);
    }
    return true;
  });

  if (filtered.length === 0) {
    grid.innerHTML = emptyState({
      icon: 'package',
      title: active.length === 0 ? 'Belum ada produk' : 'Tidak ditemukan',
      description: active.length === 0
        ? 'Tambahkan produk di menu Inventori dulu.'
        : 'Coba kata kunci lain.'
    });
    return;
  }

  grid.innerHTML = filtered.map(renderProductCard).join('');
}

function renderProductCard(item) {
  const isCustom = item.sku === 'TNM-CUSTOM';
  const isLowStock = !isCustom && Number(item.stok) <= Number(item.stok_minimum);
  const isFlexible = item.harga_fleksibel === 'Ya' || isCustom;

  return `
    <button type="button" class="kasir-product-card" data-product-id="${escapeHtml(item.id)}">
      <div class="kasir-product-name">${escapeHtml(item.name)}</div>
      ${item.varian && item.varian !== '-' ? `<div class="kasir-product-variant">${escapeHtml(item.varian)}</div>` : ''}
      <div class="kasir-product-price">
        ${formatRp(item.harga_jual)}
        ${isFlexible ? '<span class="badge badge-warning" style="margin-left:4px;font-size:0.65rem;">Fleksibel</span>' : ''}
      </div>
      <div class="kasir-product-stock ${isLowStock ? 'is-low' : ''}">
        ${isCustom ? '∞ tersedia' : `Stok: ${item.stok}`}
      </div>
    </button>
  `;
}

function renderQuickItems() {
  const section = document.getElementById('kasirFavorites');
  const grid = document.getElementById('kasirQuickGrid');
  if (!section || !grid) return;

  const inventory = state.get('inventory') || [];
  const transactions = state.get('transactions') || [];

  const counts = {};
  transactions
    .filter(tx => !tx.voided)
    .slice(0, 50)
    .forEach(tx => {
      (tx.items || []).forEach(it => {
        if (it.variant_id) {
          counts[it.variant_id] = (counts[it.variant_id] || 0) + (Number(it.qty) || 0);
        }
      });
    });

  const topIds = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, BEST_SELLER_LIMIT)
    .map(([id]) => id);

  const activeMap = new Map(inventory.map(i => [String(i.id), i]));
  const topItems = topIds
    .map(id => activeMap.get(String(id)))
    .filter(item => item && item.status === 'Aktif' && (item.sku === 'TNM-CUSTOM' || Number(item.stok) > 0));

  if (topItems.length === 0) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  grid.innerHTML = topItems.map(renderProductCard).join('');
}

function renderCart() {
  const itemsEl = document.getElementById('kasirCartItems');
  const toggleBtn = document.getElementById('kasirCartToggle');
  const countEl = document.getElementById('kasirCartCount');
  const checkoutBtn = document.getElementById('kasirCheckoutBtn');
  if (!itemsEl) return;

  const totalQty = cart.reduce((s, c) => s + c.qty, 0);

  if (countEl) countEl.textContent = String(totalQty);
  if (toggleBtn) toggleBtn.hidden = cart.length === 0;
  if (checkoutBtn) checkoutBtn.disabled = cart.length === 0;

  if (cart.length === 0) {
    itemsEl.innerHTML = emptyState({
      icon: 'shopping-cart',
      title: 'Keranjang kosong',
      description: 'Tap produk untuk menambahkan.'
    });
    return;
  }

  itemsEl.innerHTML = cart.map(renderCartItem).join('');
}

function renderCartItem(item, idx) {
  const isFlexible = item.harga_fleksibel === 'Ya' || item.sku === 'TNM-CUSTOM';
  const nameLine = item.varian && item.varian !== '-'
    ? `${item.name} · ${item.varian}`
    : item.name;

  return `
    <div class="kasir-cart-item">
      <div class="kasir-cart-item-info">
        <div class="kasir-cart-item-name">${escapeHtml(nameLine)}</div>
        <div class="kasir-cart-item-price">
          ${isFlexible
            ? `<input type="number" class="kasir-cart-price-input" data-price-idx="${idx}" value="${item.price}" min="0" inputmode="numeric" placeholder="Harga">`
            : formatRp(item.price)}
        </div>
      </div>
      <div class="kasir-cart-item-controls">
        <button type="button" class="kasir-qty-btn" data-qty-change="-1" data-item-idx="${idx}" aria-label="Kurangi">−</button>
        <span class="kasir-qty-value">${item.qty}</span>
        <button type="button" class="kasir-qty-btn" data-qty-change="1" data-item-idx="${idx}" aria-label="Tambah">+</button>
        <button type="button" class="kasir-remove-btn" data-remove-idx="${idx}" aria-label="Hapus">×</button>
      </div>
    </div>
  `;
}

function updateTotals() {
  const subtotal = cart.reduce((s, c) => s + (c.qty * c.price), 0);
  const total = Math.max(0, subtotal - diskon);

  const subtotalEl = document.getElementById('kasirSubtotal');
  const totalEl = document.getElementById('kasirTotal');
  if (subtotalEl) subtotalEl.textContent = formatRp(subtotal);
  if (totalEl) totalEl.textContent = formatRp(total);

  const isCash = paymentMethod === 'Tunai';
  const cashField = document.getElementById('kasirCashField');
  const changeEl = document.getElementById('kasirChange');
  const changeAmt = document.getElementById('kasirChangeAmount');

  if (cashField) cashField.hidden = !isCash;

  if (isCash && cashReceived > 0) {
    const change = cashReceived - total;
    if (changeEl) changeEl.hidden = false;
    if (changeAmt) {
      changeAmt.textContent = formatRp(change);
      changeAmt.classList.toggle('is-negative', change < 0);
    }
  } else if (changeEl) {
    changeEl.hidden = true;
  }
}

// ============================================================
// CART ACTIONS
// ============================================================

function addToCartById(id) {
  const inventory = state.get('inventory') || [];
  const product = inventory.find(i => String(i.id) === String(id));
  if (!product || product.status !== 'Aktif') return;

  const isCustom = product.sku === 'TNM-CUSTOM';
  const stokMax = isCustom ? Infinity : Number(product.stok) || 0;

  const existing = cart.find(c => String(c.id) === String(id));
  if (existing) {
    if (existing.qty + 1 > stokMax) {
      toastError(`Stok ${product.name} hanya ${product.stok}`);
      return;
    }
    existing.qty += 1;
  } else {
    if (!isCustom && stokMax <= 0) {
      toastError(`Stok ${product.name} habis`);
      return;
    }
    cart.push({
      id: String(product.id),
      sku: product.sku,
      name: product.name,
      varian: product.varian,
      ukuran: product.ukuran,
      qty: 1,
      price: Number(product.harga_jual) || 0,
      harga_fleksibel: product.harga_fleksibel,
      stok_max: stokMax
    });
  }

  saveCart();
  renderCart();
  updateTotals();

  // Auto-fokus ke input harga untuk item non-katalog Rp 0
  if ((product.sku === 'TNM-CUSTOM' || product.harga_fleksibel === 'Ya') && Number(product.harga_jual) === 0) {
    const idx = cart.findIndex(c => String(c.id) === String(id));
    if (idx >= 0) {
      openCart();
      setTimeout(() => {
        const inp = document.querySelector(`.kasir-cart-price-input[data-price-idx="${idx}"]`);
        inp?.focus();
        inp?.select();
      }, 120);
    }
  }
}

function changeQty(idx, delta) {
  const item = cart[idx];
  if (!item) return;
  const newQty = item.qty + delta;
  if (newQty < 1) {
    removeFromCart(idx);
    return;
  }
  if (newQty > item.stok_max) {
    toastError(`Stok maksimum ${item.stok_max}`);
    return;
  }
  item.qty = newQty;
  saveCart();
  renderCart();
  updateTotals();
}

function removeFromCart(idx) {
  if (!cart[idx]) return;
  cart.splice(idx, 1);
  saveCart();
  renderCart();
  updateTotals();
}

function saveCart() {
  storage.set(CART_KEY, cart);
}

// ============================================================
// CART MODAL (mobile)
// ============================================================

function openCart() {
  document.getElementById('kasirCart')?.classList.add('is-open');
  document.getElementById('kasirCartBackdrop')?.classList.add('is-open');
  document.body.classList.add('kasir-cart-open');
}

function closeCart() {
  document.getElementById('kasirCart')?.classList.remove('is-open');
  document.getElementById('kasirCartBackdrop')?.classList.remove('is-open');
  document.body.classList.remove('kasir-cart-open');
}

// ============================================================
// CHECKOUT
// ============================================================

async function checkout() {
  if (cart.length === 0) return;

  // ===== 1. VALIDATE =====
  const subtotal = cart.reduce((s, c) => s + (c.qty * c.price), 0);
  const total = Math.max(0, subtotal - diskon);

  if (paymentMethod === 'Tunai' && cashReceived > 0 && cashReceived < total) {
    toastError(`Uang diterima (${formatRp(cashReceived)}) kurang dari total (${formatRp(total)})`);
    return;
  }

  const inventory = state.get('inventory') || [];
  for (const it of cart) {
    const product = inventory.find(i => String(i.id) === String(it.id));
    if (!product) {
      toastError(`Produk ${it.name} tidak ditemukan`);
      return;
    }
    if (product.sku !== 'TNM-CUSTOM' && Number(product.stok) < it.qty) {
      toastError(`Stok ${it.name} berubah. Sisa ${product.stok}, diminta ${it.qty}`);
      return;
    }
  }

  // ===== 2. SNAPSHOT =====
  const snapshot = {
    items: cart.map(c => ({ ...c })),
    diskon: diskon,
    paymentMethod: paymentMethod,
    subtotal: subtotal,
    total: total,
    cashReceived: cashReceived,
    customers: customerName.trim(),
    noWa: customerWa.trim(),
    email: customerEmail.trim()
  };

    // Collect pesanan IDs dari cart (untuk auto-mark selesai)
  const pesananIdsToMark = [...new Set(
    snapshot.items.map(i => i.pesanan_id).filter(Boolean)
  )];

  // ===== 3. DISABLE BUTTON =====
  const btn = document.getElementById('kasirCheckoutBtn');
  if (!btn) return;
  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `${renderIcon('loader', { size: 18, className: 'icon-spin' })} <span>Menyimpan...</span>`;

  // ===== 4. CLEAR CART =====
  cart = [];
  diskon = 0;
  cashReceived = 0;
  customerName = '';
  customerWa = '';
  customerEmail = '';
  paymentMethod = 'Tunai';
  saveCart();
  resetInputs();
  renderCart();
  updateTotals();
  closeCart();

  // ===== 5. BUILD TX =====
  const now = new Date();
  const tx = {
    txId: createUniqueId('tx'),
    isoDate: now.toISOString(),
    date: formatDateLong(now),
    time: formatTime(now),
    items: snapshot.items.map(c => ({
      variant_id: c.id,
      sku: c.sku,
      name: c.name,
      varian: c.varian || '-',
      ukuran: c.ukuran || '-',
      condition_note: '',
      qty: c.qty,
      price: c.price,
      total: c.qty * c.price,
      customer: snapshot.customers
    })),
    subtotal: snapshot.subtotal,
    diskon: snapshot.diskon,
    finalTotal: snapshot.total,
    paymentMethod: snapshot.paymentMethod,
    cashReceived: snapshot.cashReceived,
    customers: snapshot.customers,
    noWa: snapshot.noWa,
    email: snapshot.email,
    idPesanan: pesananIdsToMark[0] || ''
  };

  // ===== 6. QUEUE + SYNC =====
  queue.enqueue('transaction_upsert', { tx });

  let syncResult = null;
  try {
    syncResult = await sync.doSync();
    if (syncResult.error) {
      toastError(`Sinkron gagal: ${syncResult.error.message}. Transaksi ada di antrean.`);
    } else if (syncResult.skipped === 'offline') {
      toastInfo('Tersimpan di antrean (offline)');
    } else if (syncResult.synced) {
      toastSuccess('Transaksi berhasil disimpan');
    }
  } catch (e) {
    toastError(`Gagal: ${e.message || e}. Transaksi ada di antrean.`);
  }

  // ===== 7. BUILD LASTTX FOR STRUK =====
  lastTx = {
    txId: tx.txId,
    receiptNo: makeReceiptNo(now, tx.txId),
    isoDate: tx.isoDate,
    date: tx.date,
    time: tx.time,
    petugas: state.get('session')?.user?.name || 'Kasir',
    items: snapshot.items.map(c => ({
      name: c.name,
      varian: c.varian,
      ukuran: c.ukuran,
      qty: c.qty,
      price: c.price,
      total: c.qty * c.price
    })),
    subtotal: snapshot.subtotal,
    diskon: snapshot.diskon,
    total: snapshot.total,
    paymentMethod: snapshot.paymentMethod,
    cashReceived: snapshot.cashReceived,
    change: snapshot.paymentMethod === 'Tunai' && snapshot.cashReceived > 0
      ? snapshot.cashReceived - snapshot.total
      : null,
    synced: Boolean(syncResult?.synced)
  };

  // ===== 8. RESTORE BUTTON =====
  btn.innerHTML = originalHtml;

  // ===== 9. SHOW STRUK =====
  showStrukModal();

  // ===== 10. AUTO-MARK PESANAN SELESAI =====
  if (pesananIdsToMark.length > 0) {
    const allPesanan = state.get('pesanan') || [];
    const pidSet = new Set(pesananIdsToMark.map(String));
    const nowIso = new Date().toISOString();
    const ops = [];
    const updatedList = allPesanan.map(p => {
      if (pidSet.has(String(p.pesanan_id))) {
        const updated = { ...p, status: 'sudah', selesai_at: nowIso };
        ops.push({ op: 'upsert', item: updated });
        return updated;
      }
      return p;
    });
    if (ops.length > 0) {
      queue.enqueue('pesanan_upsert', { ops });
      state.set('pesanan', updatedList);
      toastSuccess(`${pesananIdsToMark.length} pesanan ditandai selesai`);
    }
  }
}

function resetInputs() {
  const diskonInput = document.getElementById('kasirDiskon');
  const cashInput = document.getElementById('kasirCashReceived');
  const paymentSelect = document.getElementById('kasirPaymentMethod');
  const nameInput = document.getElementById('kasirCustomerName');
  const waInput = document.getElementById('kasirCustomerWa');
  const emailInput = document.getElementById('kasirCustomerEmail');
  if (diskonInput) diskonInput.value = '';
  if (cashInput) cashInput.value = '';
  if (paymentSelect) paymentSelect.value = 'Tunai';
  if (nameInput) nameInput.value = '';
  if (waInput) waInput.value = '';
  if (emailInput) emailInput.value = '';
  document.querySelectorAll('#kasirPayMethods .kasir-pay-btn').forEach(b => {
    const active = b.dataset.pay === 'Tunai';
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}

// ============================================================
// STRUK MODAL (5b)
// ============================================================

function makeReceiptNo(date, txId) {
  const dateKey = formatDateKey(date).replace(/-/g, '');
  const suffix = String(txId).replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase();
  return `${dateKey}-${suffix}`;
}

function showStrukModal() {
  if (!lastTx) return;
  const t = lastTx;

  const itemsHtml = t.items.map(it => {
    const nameLine = it.varian && it.varian !== '-'
      ? `${escapeHtml(it.name)} · ${escapeHtml(it.varian)}`
      : escapeHtml(it.name);
    return `
      <div class="struk-item">
        <div class="struk-item-name">${nameLine}</div>
        <div class="struk-item-line">
          <span>${it.qty} × ${formatRp(it.price)}</span>
          <span>${formatRp(it.total)}</span>
        </div>
      </div>
    `;
  }).join('');

  const content = `
    <div class="struk-wrap">
      <div class="struk-header">
        <div class="struk-store">🌸 Tsamara Florist</div>
        <div class="struk-meta">${escapeHtml(t.date)} · ${escapeHtml(t.time)}</div>
        <div class="struk-meta">Petugas: ${escapeHtml(t.petugas)}</div>
        <div class="struk-meta">No: ${escapeHtml(t.receiptNo)}</div>
      </div>
      <hr class="struk-divider">
      <div class="struk-items">${itemsHtml}</div>
      <hr class="struk-divider">
      <div class="struk-summary">
        <div class="struk-row">
          <span>Subtotal</span>
          <span>${formatRp(t.subtotal)}</span>
        </div>
        ${t.diskon > 0 ? `
          <div class="struk-row struk-row-diskon">
            <span>Diskon</span>
            <span>− ${formatRp(t.diskon)}</span>
          </div>
        ` : ''}
        <div class="struk-row struk-row-total">
          <strong>TOTAL</strong>
          <strong>${formatRp(t.total)}</strong>
        </div>
        <div class="struk-row">
          <span>Pembayaran</span>
          <span>${escapeHtml(t.paymentMethod)}</span>
        </div>
        ${t.change !== null ? `
          <div class="struk-row">
            <span>Uang Diterima</span>
            <span>${formatRp(t.cashReceived)}</span>
          </div>
          <div class="struk-row struk-row-change">
            <span>Kembalian</span>
            <span>${formatRp(t.change)}</span>
          </div>
        ` : ''}
      </div>
      <hr class="struk-divider">
      <div class="struk-footer">
        Terima kasih telah berbelanja! 🌱
      </div>
    </div>

    <div class="struk-status ${t.synced ? 'is-synced' : 'is-pending'}">
      ${t.synced
        ? `${renderIcon('check-circle', { size: 16 })} <span>Transaksi tersimpan & tersinkron</span>`
        : `${renderIcon('clock', { size: 16 })} <span>Tersimpan di antrean — akan disinkron otomatis</span>`
      }
    </div>

    <div class="struk-actions-grid">
      <button type="button" class="struk-action-btn" data-struk-action="print">
        ${renderIcon('printer', { size: 20 })}
        <span>Print</span>
      </button>
      <button type="button" class="struk-action-btn" data-struk-action="wa">
        ${renderIcon('message-circle', { size: 20 })}
        <span>Kirim WA</span>
      </button>
      <button type="button" class="struk-action-btn" data-struk-action="email">
        ${renderIcon('mail', { size: 20 })}
        <span>Kirim Email</span>
      </button>
    </div>

    <div class="struk-inputs" id="strukInputs" hidden></div>
  `;

  const modal = openModal({
    title: 'Transaksi Berhasil',
    content,
    dismissible: true,
    actions: []
  });
  if (!modal) return;

  modal.querySelectorAll('[data-struk-action]').forEach(btn => {
    btn.addEventListener('click', () => {
    const action = btn.dataset.strukAction;
    if (action === 'print') {
      const res = printReceipt(t);
      toastInfo(res.message || 'Printer belum diatur');
    } else if (action === 'wa') showWAInput(t, modal);
    else if (action === 'email') showEmailInput(t, modal);
    });
  });
}

// ============================================================
// PRINT
// ============================================================

function printStruk(t) {
  const printArea = document.getElementById('printArea');
  if (!printArea) {
    toastError('Area print tidak tersedia');
    return;
  }
  printArea.innerHTML = buildPrintHtml(t);
  window.print();
}

function buildPrintHtml(t) {
  const itemsHtml = t.items.map(it => {
    const nameLine = it.varian && it.varian !== '-'
      ? `${escapeHtml(it.name)} · ${escapeHtml(it.varian)}`
      : escapeHtml(it.name);
    return `
      <div class="print-item">
        <div class="print-item-name">${nameLine}</div>
        <div class="print-item-line">
          <span>${it.qty} × ${formatRp(it.price)}</span>
          <span>${formatRp(it.total)}</span>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="print-struk">
      <div class="print-center print-bold">🌸 TSAMARA FLORIST</div>
      <div class="print-center">Struk Pembelian</div>
      <div class="print-sep"></div>
      <div>${escapeHtml(t.date)} · ${escapeHtml(t.time)}</div>
      <div>Petugas: ${escapeHtml(t.petugas)}</div>
      <div>No: ${escapeHtml(t.receiptNo)}</div>
      <div class="print-sep"></div>
      ${itemsHtml}
      <div class="print-sep"></div>
      <div class="print-line">
        <span>Subtotal</span>
        <span>${formatRp(t.subtotal)}</span>
      </div>
      ${t.diskon > 0 ? `
        <div class="print-line">
          <span>Diskon</span>
          <span>− ${formatRp(t.diskon)}</span>
        </div>
      ` : ''}
      <div class="print-line print-bold print-total">
        <span>TOTAL</span>
        <span>${formatRp(t.total)}</span>
      </div>
      <div class="print-line">
        <span>${escapeHtml(t.paymentMethod)}</span>
        <span>${formatRp(t.total)}</span>
      </div>
      ${t.change !== null ? `
        <div class="print-line">
          <span>Tunai</span>
          <span>${formatRp(t.cashReceived)}</span>
        </div>
        <div class="print-line">
          <span>Kembalian</span>
          <span>${formatRp(t.change)}</span>
        </div>
      ` : ''}
      <div class="print-sep"></div>
      <div class="print-center">Terima kasih 🌱</div>
    </div>
  `;
}

// ============================================================
// KIRIM WA
// ============================================================

function showWAInput(t, modal) {
  const container = modal.querySelector('#strukInputs');
  if (!container) return;
  container.hidden = false;
  container.innerHTML = `
    <div class="form-field">
      <label for="strukPhone">No. WA Pembeli (opsional)</label>
      <input type="tel" id="strukPhone" placeholder="08xx-xxxx-xxxx" inputmode="tel">
      <div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">
        Kosongkan untuk kirim ke WA toko (rekap penjualan).
      </div>
    </div>
    <button type="button" class="btn btn-primary btn-full" id="strukSendWaBtn">
      ${renderIcon('message-circle', { size: 16 })}
      <span>Buka WhatsApp</span>
    </button>
  `;
  setTimeout(() => container.querySelector('#strukPhone')?.focus(), 100);
  container.querySelector('#strukSendWaBtn')?.addEventListener('click', () => {
    const phone = container.querySelector('#strukPhone')?.value.trim() || '';
    openWA(t, phone);
    closeModal();
  });
}

function openWA(t, phone) {
  const msg = buildWAMessage(t);
  const cleanPhone = normalizeWaPhone(phone);
  const targetPhone = cleanPhone || STORE_WA_NUMBER;
  const isDesktop = window.innerWidth >= 840;
  const url = isDesktop
    ? `https://web.whatsapp.com/send?phone=${targetPhone}&text=${encodeURIComponent(msg)}`
    : `whatsapp://send?phone=${targetPhone}&text=${encodeURIComponent(msg)}`;
  if (isDesktop) {
    window.open(url, '_blank', 'noopener');
  } else {
    window.location.href = url;
  }
}

function buildWAMessage(t) {
  const lines = [];
  lines.push(`*TSAMARA FLORIST* · ${t.receiptNo}`);
  lines.push(`${formatWaktuBersih(t.isoDate) || t.time} WIB · ${t.petugas}`);
  lines.push('---');
  t.items.forEach(it => {
    const nameLine = it.varian && it.varian !== '-'
      ? `${it.name} (${it.varian})`
      : it.name;
    lines.push(`• ${nameLine} x${it.qty} = ${formatRp(it.total)}`);
  });
  lines.push('---');
  if (t.diskon > 0) lines.push(`Diskon: -${formatRp(t.diskon)}`);
  lines.push(`*Total: ${formatRp(t.total)}* (${t.paymentMethod})`);
  lines.push('');
  lines.push('Lihat struk selengkapnya di email.');
  return lines.join('\n');
}

// ============================================================
// KIRIM EMAIL
// ============================================================

function showEmailInput(t, modal) {
  const container = modal.querySelector('#strukInputs');
  if (!container) return;
  container.hidden = false;
  container.innerHTML = `
    <div class="form-field">
      <label for="strukEmail">Email Pembeli</label>
      <input type="email" id="strukEmail" placeholder="nama@email.com" inputmode="email" autocomplete="email">
    </div>
    <button type="button" class="btn btn-primary btn-full" id="strukSendEmailBtn">
      ${renderIcon('mail', { size: 16 })}
      <span>Kirim Email</span>
    </button>
  `;
  setTimeout(() => container.querySelector('#strukEmail')?.focus(), 100);
  container.querySelector('#strukSendEmailBtn')?.addEventListener('click', () => sendEmail(t, modal));
}

async function sendEmail(t, modal) {
  const container = modal.querySelector('#strukInputs');
  if (!container) return;

  const emailInput = container.querySelector('#strukEmail');
  const email = emailInput?.value.trim() || '';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    toastError('Format email tidak valid');
    emailInput?.focus();
    return;
  }

  if (!navigator.onLine) {
    toastError('Butuh koneksi internet untuk kirim email');
    return;
  }

  const btn = container.querySelector('#strukSendEmailBtn');
  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `${renderIcon('loader', { size: 16, className: 'icon-spin' })} <span>Mengirim...</span>`;

  // If not synced yet, try sync first
  if (!t.synced) {
    try {
      const syncResult = await sync.doSync();
      if (syncResult.synced) {
        t.synced = true;
      } else {
        toastError('Transaksi belum tersinkron. Coba lagi nanti.');
        btn.innerHTML = originalHtml;
        btn.disabled = false;
        return;
      }
    } catch (e) {
      toastError(`Sinkron gagal: ${e.message || e}`);
      btn.innerHTML = originalHtml;
      btn.disabled = false;
      return;
    }
  }

  // Send email
  try {
    const result = await api.email.sendReceipt(t.txId, email);
    if (result.sent) {
      toastSuccess(`Struk terkirim ke ${email}`);
      btn.innerHTML = `${renderIcon('check', { size: 16 })} <span>Terkirim</span>`;
    } else {
      toastError(`Gagal kirim: ${result.error || 'Unknown error'}`);
      btn.innerHTML = originalHtml;
      btn.disabled = false;
    }
  } catch (e) {
    toastError(`Gagal kirim: ${e.message || e}`);
    btn.innerHTML = originalHtml;
    btn.disabled = false;
  }
}

// ============================================================
// PRELOAD FROM PESANAN (6b)
// ============================================================

/**
 * Pre-load keranjang dari pesanan (Konversi Pesanan → Transaksi).
 * Cari produk cocok di inventory, tambah ke cart.
 * @param {object} pesanan - { pesanan_id, customer, tanaman, jumlah, ... }
 * @returns {{ok: boolean, product?: object, qty?: number, error?: string}}
 */
export function preloadFromPesanan(pesanan) {
  if (!pesanan) return { ok: false, error: 'Data pesanan tidak valid' };

  const inventory = state.get('inventory') || [];
  const q = normalizeSearch(pesanan.tanaman || '');
  if (!q) return { ok: false, error: 'Nama tanaman kosong' };

  // Cari match: exact dulu, lalu partial
  let match = inventory.find(i =>
    i.status === 'Aktif' && normalizeSearch(i.name) === q
  );
  if (!match) {
    match = inventory.find(i =>
      i.status === 'Aktif' && (
        normalizeSearch(i.name).includes(q) ||
        q.includes(normalizeSearch(i.name))
      )
    );
  }

  if (!match) {
    return { ok: false, error: `"${pesanan.tanaman}" tidak ditemukan di inventori` };
  }

  const isCustom = match.sku === 'TNM-CUSTOM';
  const stokMax = isCustom ? Infinity : Number(match.stok) || 0;
  const qty = Number(pesanan.jumlah) || 1;

  if (!isCustom && stokMax <= 0) {
    return { ok: false, error: `Stok ${match.name} habis` };
  }
  if (!isCustom && stokMax < qty) {
    return { ok: false, error: `Stok ${match.name} sisa ${match.stok}, pesanan ${qty}` };
  }

  // Tambah ke cart
  const existing = cart.find(c => String(c.id) === String(match.id));
  if (existing) {
    existing.qty += qty;
    if (pesanan.pesanan_id) existing.pesanan_id = pesanan.pesanan_id;
  } else {
    cart.push({
      id: String(match.id),
      sku: match.sku,
      name: match.name,
      varian: match.varian,
      ukuran: match.ukuran,
      qty: qty,
      price: Number(match.harga_jual) || 0,
      harga_fleksibel: match.harga_fleksibel,
      stok_max: stokMax,
      pesanan_id: pesanan.pesanan_id || null
    });
  }

  saveCart();
  return { ok: true, product: match, qty: qty };
}