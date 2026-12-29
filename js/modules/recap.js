// ============================================================
// RECAP BULANAN — Agregasi server-side ringan + kirim email
// ============================================================

import * as api from '../core/api.js';
import { on } from '../core/events.js';
import { escapeHtml, formatRp } from '../core/utils.js';
import { toastError, toastSuccess, toastInfo } from '../components/toast.js';
import { renderIcon } from '../components/icon.js';

let selectedMonth = getCurrentMonth();
let lastData = null;
let wired = false;

function getCurrentMonth() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date()).slice(0, 7);
  } catch (_) {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
}

export function init() {
  on('page:show', ({ page }) => {
    if (page === 'recap') {
      renderShell();
      wireOnce();
      loadRecap();
    }
  });
}

function renderShell() {
  const root = document.getElementById('recapRoot');
  if (!root || root.dataset.ready === '1') return;
  root.dataset.ready = '1';
  root.innerHTML = `
    <div class="recap-header">
      <h2>Recap Bulanan</h2>
      <div class="recap-controls">
        <input type="month" id="recapMonthInput" value="${escapeHtml(selectedMonth)}" aria-label="Pilih bulan">
        <button type="button" class="btn btn-outline btn-small" id="recapReloadBtn">Muat Ulang</button>
      </div>
    </div>
    <div id="recapBody">
      <div class="empty-state">Memuat rekap bulan ${escapeHtml(selectedMonth)}...</div>
    </div>
    <button type="button" class="btn btn-primary btn-full" id="recapSendEmailBtn" style="margin-top:8px;">
      <span class="icon-slot">${renderIcon('mail', { size: 18 })}</span>
      <span>Kirim Rekap ke Email</span>
    </button>
  `;
}

function wireOnce() {
  if (wired) return;
  wired = true;

  document.getElementById('recapMonthInput')?.addEventListener('change', (e) => {
    if (e.target.value) {
      selectedMonth = e.target.value;
      loadRecap();
    }
  });
  document.getElementById('recapReloadBtn')?.addEventListener('click', loadRecap);
  document.getElementById('recapSendEmailBtn')?.addEventListener('click', sendRecapEmail);
}

async function loadRecap() {
  const body = document.getElementById('recapBody');
  if (!body) return;
  body.innerHTML = `<div class="empty-state">Mengambil ringkasan ${escapeHtml(selectedMonth)}...</div>`;

  try {
    const data = await api.recap.monthly(selectedMonth);
    lastData = data;
    renderRecapData(data);
  } catch (err) {
    body.innerHTML = `<div class="card"><div class="text-danger">Gagal memuat rekap: ${escapeHtml(err.message || err)}</div></div>`;
  }
}

function renderRecapData(d) {
  const body = document.getElementById('recapBody');
  if (!body) return;

  const totalMetode = Math.max(1, (d.metode?.Tunai || 0) + (d.metode?.QRIS || 0) + (d.metode?.Transfer || 0));
  const topMax = d.top_items && d.top_items.length ? Math.max(1, d.top_items[0].qty) : 1;

  body.innerHTML = `
    <div class="recap-kpi-grid">
      <div class="stat-card">
        <div class="stat-card-label">Omzet Bersih</div>
        <div class="stat-card-number tabular-nums">${formatRp(d.omzet_bersih)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label">Jumlah Nota</div>
        <div class="stat-card-number tabular-nums">${d.tx_count}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label">Rata-rata Nota</div>
        <div class="stat-card-number tabular-nums">${formatRp(d.rata_rata_nota)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-card-label">Total Diskon</div>
        <div class="stat-card-number tabular-nums text-danger">${formatRp(d.total_diskon)}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">Metode Pembayaran</div>
      ${['Tunai', 'QRIS', 'Transfer'].map(m => {
        const val = d.metode?.[m] || 0;
        const pct = Math.round((val / totalMetode) * 100);
        return `
          <div class="recap-bar-row">
            <div class="flex-between">
              <span>${m}</span>
              <strong class="tabular-nums">${formatRp(val)} (${pct}%)</strong>
            </div>
            <div class="recap-bar-track"><div class="recap-bar-fill" style="width:${pct}%"></div></div>
          </div>
        `;
      }).join('')}
    </div>

    <div class="card">
      <div class="card-title">Arus Kas Laci &amp; Selisih</div>
      <div class="recap-kv"><span>Penjualan Tunai</span><strong class="tabular-nums">${formatRp(d.kas?.penjualan_tunai)}</strong></div>
      <div class="recap-kv"><span>Operasional</span><strong class="tabular-nums text-danger">− ${formatRp(d.kas?.operasional)}</strong></div>
      <div class="recap-kv"><span>Kulakan</span><strong class="tabular-nums text-danger">− ${formatRp(d.kas?.kulakan)}</strong></div>
      <div class="recap-kv"><span>Setor Pemilik</span><strong class="tabular-nums">− ${formatRp(d.kas?.setor_pemilik)}</strong></div>
      <div class="recap-kv recap-kv-border"><span>Akumulasi Selisih Kas</span><strong class="tabular-nums">${formatRp(d.selisih_kas)}</strong></div>
    </div>

    <div class="card">
      <div class="card-title">Top 5 Barang Terlaris</div>
      ${(!d.top_items || d.top_items.length === 0)
        ? '<div class="empty-state" style="padding:10px;">Belum ada penjualan pada bulan ini.</div>'
        : d.top_items.map(it => {
            const pct = Math.round((it.qty / topMax) * 100);
            return `
              <div class="recap-bar-row">
                <div class="flex-between">
                  <span class="recap-item-name">${escapeHtml(it.name)}</span>
                  <strong class="tabular-nums">${it.qty} · ${formatRp(it.total)}</strong>
                </div>
                <div class="recap-bar-track"><div class="recap-bar-fill is-secondary" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join('')}
    </div>

    <div class="card">
      <div class="card-title">Stok Kritis Saat Ini</div>
      <div class="recap-kv"><span>Habis (Stok = 0)</span><strong class="text-danger tabular-nums">${d.stok_kritis?.habis || 0} item</strong></div>
      <div class="recap-kv"><span>Menipis</span><strong class="tabular-nums">${d.stok_kritis?.menipis || 0} item</strong></div>
    </div>

    ${d.hasHppData ? `
      <div class="card">
        <div class="card-title">Laba Kotor</div>
        <div class="stat-card-number tabular-nums" style="color:var(--success);">${formatRp(d.laba_kotor)}</div>
      </div>
    ` : `
      <p class="recap-note">Isi Harga Modal di Inventori untuk melihat laba kotor.</p>
    `}
  `;
}

async function sendRecapEmail() {
  const btn = document.getElementById('recapSendEmailBtn');
  if (!btn) return;
  if (!navigator.onLine) {
    toastError('Butuh koneksi internet untuk kirim email rekap.');
    return;
  }
  btn.disabled = true;
  toastInfo('Mengirim rekap ke email...');
  try {
    const res = await api.email.sendRecap(selectedMonth);
    if (res && res.sent) {
      toastSuccess(`Recap ${selectedMonth} terkirim ke email.`);
    } else {
      toastError(`Gagal kirim: ${res?.error || 'Tidak diketahui'}`);
    }
  } catch (err) {
    toastError(`Gagal kirim: ${err.message || err}`);
  } finally {
    btn.disabled = false;
  }
}
