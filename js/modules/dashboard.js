// ============================================================
// DASHBOARD — Render ringkasan dari state
// ============================================================

import * as state from '../core/state.js';
import { on, emit } from '../core/events.js';
import { renderIcon } from '../components/icon.js';
import { escapeHtml, formatRp, formatDateLong, formatDateKey } from '../core/utils.js';

let clockTimer = null;

// ============================================================
// INIT
// ============================================================

export function init() {
  on('page:show', ({ page }) => {
    if (page === 'dashboard') {
      render();
      startClock();
    } else {
      stopClock();
    }
  });

  on('state:transactions', render);
  on('state:inventory', render);
  on('state:pesanan', render);
  on('state:lastSyncAt', render);

  // Initial render (in case dashboard is already active)
  render();
  startClock();
}

// ============================================================
// CLOCK
// ============================================================

function startClock() {
  stopClock();
  clockTimer = setInterval(updateClockElements, 1000);
  updateClockElements();
}

function stopClock() {
  if (clockTimer) {
    clearInterval(clockTimer);
    clockTimer = null;
  }
}

function updateClockElements() {
  const timeEl = document.getElementById('dashboardClock');
  const dateEl = document.getElementById('dashboardDate');
  if (timeEl) timeEl.textContent = new Date().toLocaleTimeString('id-ID');
  if (dateEl) dateEl.textContent = formatDateLong(new Date());
}

// ============================================================
// RENDER
// ============================================================

function render() {
  const container = document.getElementById('page-dashboard');
  if (!container) return;

  const session = state.get('session');
  const transactions = state.get('transactions') || [];
  const inventory = state.get('inventory') || [];
  const pesanan = state.get('pesanan') || [];
  const lastSyncAt = state.get('lastSyncAt');

  // Compute stats
  const today = new Date();
  const todayKey = formatDateKey(today);
  const monthKey = todayKey.slice(0, 7);

  const activeTx = transactions.filter(tx => !tx.voided);

  const todayTx = activeTx.filter(tx => {
    const iso = tx.iso_date || tx.isoDate;
    if (!iso) return false;
    const d = new Date(iso);
    return !isNaN(d.getTime()) && formatDateKey(d) === todayKey;
  });

  const monthTx = activeTx.filter(tx => {
    const iso = tx.iso_date || tx.isoDate;
    if (!iso) return false;
    const d = new Date(iso);
    return !isNaN(d.getTime()) && formatDateKey(d).slice(0, 7) === monthKey;
  });

  const todayRevenue = todayTx.reduce((s, tx) => s + (Number(tx.final_total) || 0), 0);
  const monthRevenue = monthTx.reduce((s, tx) => s + (Number(tx.final_total) || 0), 0);
  const todayCount = todayTx.length;

  const pendingOrders = pesanan.filter(p => String(p.status).toLowerCase() === 'belum');

  const lowStock = inventory.filter(i =>
    i.status === 'Aktif' &&
    i.sku !== 'TNM-CUSTOM' &&
    Number(i.stok) <= Number(i.stok_minimum) &&
    Number(i.stok) > 0
  );

  const hasSynced = Boolean(lastSyncAt);
  const isAdmin = session?.user?.role === 'admin';

  const greeting = isAdmin
    ? `Mode Admin · ${escapeHtml(session.user.name)}`
    : `Shift Kasir · ${escapeHtml(session?.user?.name || 'Karyawan')}`;

  const statsHtml = hasSynced ? `
    <div class="dashboard-stats">
      <div class="stat-card">
        <div class="stat-card-number">${formatRp(todayRevenue)}</div>
        <div class="stat-card-label">Pendapatan Hari Ini</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-number">${todayCount}</div>
        <div class="stat-card-label">Transaksi Hari Ini</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-number">${formatRp(monthRevenue)}</div>
        <div class="stat-card-label">Bulan Ini</div>
      </div>
      <div class="stat-card ${pendingOrders.length > 0 ? 'is-warning' : ''}">
        <div class="stat-card-number">${pendingOrders.length}</div>
        <div class="stat-card-label">Pesanan Belum</div>
      </div>
    </div>
  ` : `
    <div class="card">
      <div class="card-title">
        <span class="icon-slot">${renderIcon('refresh-cw', { size: 18 })}</span>
        <span>Belum Sinkron</span>
      </div>
      <p style="color:var(--text-secondary); margin-bottom:12px;">
        Data belum ditarik dari server. Klik tombol sinkron di atas atau tombol di bawah.
      </p>
      <button type="button" class="btn btn-primary btn-full" id="dashboardSyncBtn">
        <span class="icon-slot">${renderIcon('refresh-cw', { size: 16 })}</span>
        <span>Sinkron Sekarang</span>
      </button>
    </div>
  `;

  const lowStockHtml = lowStock.length > 0 ? `
    <div class="card">
      <div class="card-title" style="color:var(--warning);">
        <span class="icon-slot" style="color:var(--warning);">${renderIcon('alert-triangle', { size: 18 })}</span>
        <span>Stok Menipis (${lowStock.length})</span>
      </div>
      ${lowStock.slice(0, 8).map(i => `
        <div class="flex-between" style="padding:6px 0; border-bottom:1px solid var(--border);">
          <span>${escapeHtml(i.name)}${i.varian && i.varian !== '-' ? ` · ${escapeHtml(i.varian)}` : ''}</span>
          <span class="badge badge-warning">${i.stok} / ${i.stok_minimum} ${escapeHtml(i.satuan || '')}</span>
        </div>
      `).join('')}
      ${lowStock.length > 8 ? `<div style="font-size:0.8125rem; color:var(--text-muted); margin-top:8px;">+ ${lowStock.length - 8} lainnya...</div>` : ''}
    </div>
  ` : '';

  const pendingOrdersHtml = pendingOrders.length > 0 ? `
    <div class="card">
      <div class="card-title">
        <span class="icon-slot">${renderIcon('clipboard-list', { size: 18 })}</span>
        <span>Pesanan Belum Selesai (${pendingOrders.length})</span>
      </div>
      ${pendingOrders.slice(0, 8).map(p => `
        <div class="flex-between" style="padding:6px 0; border-bottom:1px solid var(--border);">
          <div>
            <strong>${escapeHtml(p.customer)}</strong>
            <div style="font-size:0.8125rem; color:var(--text-secondary);">
              ${escapeHtml(p.tanaman)} ×${p.jumlah}
            </div>
          </div>
          ${p.tanggal ? `<span class="badge badge-info">${escapeHtml(p.tanggal)}</span>` : ''}
        </div>
      `).join('')}
      ${pendingOrders.length > 8 ? `<div style="font-size:0.8125rem; color:var(--text-muted); margin-top:8px;">+ ${pendingOrders.length - 8} lainnya...</div>` : ''}
    </div>
  ` : '';

  const allClearHtml = hasSynced && lowStock.length === 0 && pendingOrders.length === 0 ? `
    <div class="card">
      <div class="card-title">
        <span class="icon-slot">${renderIcon('seedling', { size: 18 })}</span>
        <span>Status Kios</span>
      </div>
      <p style="color:var(--text-secondary); margin-bottom:12px;">
        Semua stok aman dan tidak ada pesanan yang tertunda.
      </p>
      <button type="button" class="btn btn-secondary btn-full" id="dashboardGoKasir">
        <span class="icon-slot">${renderIcon('shopping-cart', { size: 16 })}</span>
        <span>Buka Layar Kasir</span>
      </button>
    </div>
  ` : '';

  const quickActionsHtml = `
    <div class="card">
      <div class="card-title">
        <span class="icon-slot">${renderIcon('shopping-cart', { size: 18 })}</span>
        <span>Aksi Cepat</span>
      </div>
      <div class="dashboard-quick-actions">
        <button type="button" class="btn btn-primary btn-full" id="dashboardGoKasir">
          <span class="icon-slot">${renderIcon('shopping-cart', { size: 16 })}</span>
          <span>Buka Kasir</span>
        </button>
        <button type="button" class="btn btn-secondary btn-full" id="dashboardGoShift">
          <span class="icon-slot">${renderIcon('store', { size: 16 })}</span>
          <span>Tutup Shift</span>
        </button>
        <button type="button" class="btn btn-outline btn-full" id="dashboardGoStok">
          <span class="icon-slot">${renderIcon('package', { size: 16 })}</span>
          <span>Cek Stok</span>
        </button>
        <button type="button" class="btn btn-outline btn-full" id="dashboardGoPesanan">
          <span class="icon-slot">${renderIcon('clipboard-list', { size: 16 })}</span>
          <span>Lihat Pesanan</span>
        </button>
      </div>
    </div>
  `;

  container.innerHTML = `
    <div class="dashboard-hero">
      <div class="dashboard-hero-greeting">${greeting}</div>
      <div class="dashboard-hero-date" id="dashboardDate"></div>
      <div class="dashboard-hero-time" id="dashboardClock">--:--:--</div>
    </div>

    ${statsHtml}

    <div class="dashboard-grid">
      <div class="dashboard-col">
        ${lowStockHtml}
        ${pendingOrdersHtml}
        ${allClearHtml}
      </div>
      <div class="dashboard-col">
        ${quickActionsHtml}
      </div>
    </div>
  `;

  // Wire sync button if present
  container.querySelector('#dashboardSyncBtn')?.addEventListener('click', async () => {
    const { doSync } = await import('./sync.js');
    await doSync();
  });

  container.querySelector('#dashboardGoKasir')?.addEventListener('click', () => {
    window.location.hash = '#/kasir';
  });
  container.querySelector('#dashboardGoShift')?.addEventListener('click', () => {
    window.location.hash = '#/shift';
  });
  container.querySelector('#dashboardGoStok')?.addEventListener('click', () => {
    window.location.hash = '#/inventori';
  });
  container.querySelector('#dashboardGoPesanan')?.addEventListener('click', () => {
    window.location.hash = '#/pesanan';
  });

  updateClockElements();
}