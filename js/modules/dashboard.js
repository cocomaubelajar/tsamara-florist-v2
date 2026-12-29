// ============================================================
// DASHBOARD (Home) — Ringkas, tanpa jam live, cepat dibaca
// Urutan:
//  1. Header ringkas (sapaan + tanggal pendek + Online / Antrean)
//  2. Ringkasan Hari Ini (Omzet, jumlah tx, Tunai vs Non-Tunai)
//  3. Aksi Cepat 2x2 (Kasir Baru, Stok, Catat Keluar, Tutup Kios)
//  4. Alert Cerdas (Stok habis/menipis -> buka Stok; pesanan jatuh tempo)
//  5. Kas Laci Sesi Berjalan (Pengeluaran & Sisa Kas Seharusnya)
//  6. Transaksi Terakhir (3-5 baris) + tautan "Lihat semua"
// ============================================================

import * as state from '../core/state.js';
import * as queue from '../core/queue.js';
import * as storage from '../core/storage.js';
import { on } from '../core/events.js';
import { renderIcon } from '../components/icon.js';
import {
  escapeHtml, formatRp, formatDateKey,
  formatTanggalPendek, formatWaktuBersih
} from '../core/utils.js';

export function init() {
  on('page:show', ({ page }) => {
    if (page === 'dashboard') render();
  });
  on('state:transactions', render);
  on('state:inventory', render);
  on('state:pesanan', render);
  on('state:lastSyncAt', render);
  on('queue:changed', render);
  window.addEventListener('online', render);
  window.addEventListener('offline', render);

  render();
}

function render() {
  const container = document.getElementById('page-dashboard');
  if (!container) return;

  const session = state.get('session');
  const transactions = state.get('transactions') || [];
  const inventory = state.get('inventory') || [];
  const pesanan = state.get('pesanan') || [];

  const today = new Date();
  const todayKey = formatDateKey(today);
  const shortDate = formatTanggalPendek(today);
  const pendingQueue = queue.getPendingCount() + queue.getFailedCount();
  const isOnline = navigator.onLine;
  const statusText = !isOnline ? 'Offline' : (pendingQueue > 0 ? `Antrean: ${pendingQueue}` : 'Online');
  const statusCls = !isOnline ? 'is-offline' : (pendingQueue > 0 ? 'is-pending' : 'is-online');

  const activeTx = transactions.filter(tx => !tx.voided);
  const todayTx = activeTx.filter(tx => {
    const iso = tx.iso_date || tx.isoDate;
    if (!iso) return false;
    const d = new Date(iso);
    return !isNaN(d.getTime()) && formatDateKey(d) === todayKey;
  });

  const todayTunai = todayTx
    .filter(tx => tx.payment_method === 'Tunai')
    .reduce((s, tx) => s + (Number(tx.final_total) || 0), 0);
  const todayNonTunai = todayTx
    .filter(tx => tx.payment_method !== 'Tunai')
    .reduce((s, tx) => s + (Number(tx.final_total) || 0), 0);
  const todayTotal = todayTunai + todayNonTunai;

  // Draft Kas Laci sesi berjalan
  const draft = storage.get('shiftDraft', { modal: 0, pengeluaran: [] }) || { modal: 0, pengeluaran: [] };
  const totalPengeluaran = (Array.isArray(draft.pengeluaran) ? draft.pengeluaran : [])
    .reduce((s, p) => s + (Number(p.nominal) || 0), 0);
  const sisaKasLaci = (Number(draft.modal) || 0) + todayTunai - totalPengeluaran;

  // Alert Cerdas: stok habis & menipis (hanya item dengan Stok Minimum > 0)
  const activeInv = inventory.filter(i => i.status === 'Aktif' && i.sku !== 'TNM-CUSTOM' && Number(i.stok_minimum) > 0);
  const stokHabis = activeInv.filter(i => Number(i.stok) === 0).length;
  const stokMenipis = activeInv.filter(i => Number(i.stok) > 0 && Number(i.stok) <= Number(i.stok_minimum)).length;

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const dueOrders = pesanan.filter(p => {
    if (String(p.status).toLowerCase() === 'sudah') return false;
    if (!p.tanggal) return false;
    const d = /^\d{4}-\d{2}-\d{2}$/.test(p.tanggal) ? new Date(p.tanggal + 'T12:00:00') : new Date(p.tanggal);
    return !isNaN(d.getTime()) && d <= endOfToday;
  }).length;

  // Transaksi terakhir (max 5)
  const recentTx = [...transactions]
    .sort((a, b) => (new Date(b.iso_date || 0).getTime() || 0) - (new Date(a.iso_date || 0).getTime() || 0))
    .slice(0, 5);

  const userName = session?.user?.name || 'Kasir';

  container.innerHTML = `
    <div class="dash-compact-header">
      <div class="dash-header-left">
        <h2 class="dash-greeting">Halo, ${escapeHtml(userName)}</h2>
        <span class="dash-date">${escapeHtml(shortDate)}</span>
      </div>
      <span class="dash-conn-pill ${statusCls}">${escapeHtml(statusText)}</span>
    </div>

    <div class="card dash-summary-card">
      <div class="dash-summary-top">
        <div>
          <div class="dash-summary-label">Omzet Hari Ini</div>
          <div class="dash-summary-amount tabular-nums">${formatRp(todayTotal)}</div>
        </div>
        <div class="dash-summary-count">
          <span class="tabular-nums">${todayTx.length}</span>
          <small>transaksi</small>
        </div>
      </div>
      <div class="dash-summary-split">
        <span>Tunai <strong class="tabular-nums">${formatRp(todayTunai)}</strong></span>
        <span>Non-Tunai <strong class="tabular-nums">${formatRp(todayNonTunai)}</strong></span>
      </div>
    </div>

    <div class="dash-quick-grid">
      <button type="button" class="dash-quick-btn is-primary" id="dashGoKasir">
        <span class="icon-slot">${renderIcon('shopping-cart', { size: 20 })}</span>
        <span>Kasir Baru</span>
      </button>
      <button type="button" class="dash-quick-btn" id="dashGoStok">
        <span class="icon-slot">${renderIcon('package', { size: 20 })}</span>
        <span>Stok</span>
      </button>
      <button type="button" class="dash-quick-btn" id="dashGoKeluar">
        <span class="icon-slot">${renderIcon('dollar-sign', { size: 20 })}</span>
        <span>Catat Keluar</span>
      </button>
      <button type="button" class="dash-quick-btn" id="dashGoShift">
        <span class="icon-slot">${renderIcon('store', { size: 20 })}</span>
        <span>Tutup Kios</span>
      </button>
    </div>

    ${(stokHabis > 0 || stokMenipis > 0 || dueOrders > 0) ? `
      <div class="card dash-alert-card">
        <div class="card-title">
          <span class="icon-slot">${renderIcon('alert-triangle', { size: 17 })}</span>
          <span>Perlu Perhatian</span>
        </div>
        <div class="dash-alert-list">
          ${(stokHabis > 0 || stokMenipis > 0) ? `
            <button type="button" class="dash-alert-item" id="dashAlertStok">
              <span>Stok kritis: <strong>${stokHabis} habis</strong> · <strong>${stokMenipis} menipis</strong></span>
              <span class="dash-alert-arrow">›</span>
            </button>
          ` : ''}
          ${dueOrders > 0 ? `
            <button type="button" class="dash-alert-item" id="dashAlertPesanan">
              <span>Pesanan jatuh tempo: <strong>${dueOrders} pesanan</strong></span>
              <span class="dash-alert-arrow">›</span>
            </button>
          ` : ''}
        </div>
      </div>
    ` : ''}

    <div class="card dash-drawer-card">
      <div class="flex-between">
        <span class="text-secondary">Pengeluaran Sesi</span>
        <strong class="text-danger tabular-nums">− ${formatRp(totalPengeluaran)}</strong>
      </div>
      <div class="flex-between" style="margin-top:6px;">
        <span>Sisa Kas Laci Seharusnya</span>
        <strong class="dash-drawer-sisa tabular-nums">${formatRp(sisaKasLaci)}</strong>
      </div>
    </div>

    <div class="card dash-recent-card">
      <div class="flex-between" style="margin-bottom:8px;">
        <div class="card-title" style="margin-bottom:0;">
          <span class="icon-slot">${renderIcon('history', { size: 17 })}</span>
          <span>Transaksi Terakhir</span>
        </div>
        <button type="button" class="dash-link-btn" id="dashGoRiwayat">Lihat semua</button>
      </div>
      ${recentTx.length === 0 ? `
        <div class="empty-state" style="padding:16px 8px;">Belum ada transaksi hari ini.</div>
      ` : `
        <div class="dash-recent-list">
          ${recentTx.map(tx => `
            <div class="dash-recent-row ${tx.voided ? 'is-voided' : ''}">
              <div class="dash-recent-main">
                <strong>${escapeHtml(tx.no_nota || tx.customers || 'Umum')}</strong>
                <small>${escapeHtml(formatWaktuBersih(tx.iso_date) || tx.time_str || '')} · ${escapeHtml(tx.payment_method || 'Tunai')}</small>
              </div>
              <strong class="tabular-nums">${formatRp(tx.final_total)}</strong>
            </div>
          `).join('')}
        </div>
      `}
    </div>
  `;

  container.querySelector('#dashGoKasir')?.addEventListener('click', () => { window.location.hash = '#/kasir'; });
  container.querySelector('#dashGoStok')?.addEventListener('click', () => { window.location.hash = '#/inventori'; });
  container.querySelector('#dashGoKeluar')?.addEventListener('click', () => { window.location.hash = '#/shift'; });
  container.querySelector('#dashGoShift')?.addEventListener('click', () => { window.location.hash = '#/shift'; });
  container.querySelector('#dashGoRiwayat')?.addEventListener('click', () => { window.location.hash = '#/riwayat'; });
  container.querySelector('#dashAlertPesanan')?.addEventListener('click', () => { window.location.hash = '#/pesanan'; });
  container.querySelector('#dashAlertStok')?.addEventListener('click', () => {
    state.set('inventoriFilterPreset', 'kritis');
    window.location.hash = '#/inventori';
  });
}
