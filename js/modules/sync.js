// ============================================================
// SYNC — Delta sync, auto-sync, badge state, sync modal
// ============================================================

import * as api from '../core/api.js';
import * as state from '../core/state.js';
import * as queue from '../core/queue.js';
import { on, emit } from '../core/events.js';
import { renderIcon } from '../components/icon.js';
import { escapeHtml, relativeTime } from '../core/utils.js';
import { openModal, closeModal } from '../components/modal.js';
import { toastError, toastSuccess, toastInfo } from '../components/toast.js';

let isSyncing = false;
let lastSyncAttempt = 0;

// ============================================================
// INIT
// ============================================================

export function init() {
  // Queue events → update badge
  on('queue:changed', updateBadge);
  on('queue:start', updateBadge);
  on('queue:end', updateBadge);
  on('queue:synced', updateBadge);
  on('queue:failed', updateBadge);
  on('queue:offline', updateBadge);
  on('queue:no-session', updateBadge);

  window.addEventListener('online', updateBadge);
  window.addEventListener('offline', updateBadge);

  document.getElementById('syncStatusBtn')?.addEventListener('click', openSyncModal);

  // Listen to auth events
  on('auth:login-success', () => {
    updateBadge();
  });
  on('auth:logout', () => {
    isSyncing = false;
    updateBadge();
  });

  updateBadge();
}

// ============================================================
// SYNC EXECUTION
// ============================================================

export async function doSync() {
  if (!state.isAuthenticated()) {
    updateBadge();
    return { skipped: 'no-session' };
  }
  if (!navigator.onLine) {
    updateBadge();
    return { skipped: 'offline' };
  }
  if (isSyncing) return { skipped: 'in-progress' };

  isSyncing = true;
  lastSyncAttempt = Date.now();
  updateBadge();

  try {
    // 1. Flush queue first
    const flushResult = await queue.flush();

    // If auth error, don't proceed with delta sync
    if (flushResult.needsAuth) {
      toastError('Sesi berakhir. Silakan login ulang.');
      state.clear('session');
      emit('auth:logout');
      return { skipped: 'needs-auth' };
    }

    // 2. Delta fetch
    const lastSyncAt = state.get('lastSyncAt');
    const since = lastSyncAt || '1970-01-01T00:00:00.000Z';
    const data = await api.sync.since(since);

    // 3. Apply to state
    applySyncData(data);

    // 4. Update lastSyncAt
    state.set('lastSyncAt', data.server_time);
    state.set('syncMeta', {
      lastSuccess: data.server_time,
      lastError: null,
      lastAttempt: new Date().toISOString()
    });

    emit('sync:completed', data);
    return { synced: true, data };
  } catch (e) {
    console.error('[sync] error:', e);

    if (e.code === 'AUTH_INVALID' || e.code === 'AUTH_MISSING') {
      toastError('Sesi berakhir. Silakan login ulang.');
      state.clear('session');
      emit('auth:logout');
      return { error: e, needsAuth: true };
    }

    state.set('syncMeta', {
      lastError: e.message || String(e),
      lastAttempt: new Date().toISOString()
    });
    return { error: e };
  } finally {
    isSyncing = false;
    updateBadge();
  }
}

/**
 * Merge data dari server ke state (upsert by primary key).
 */
function applySyncData(data) {
  if (Array.isArray(data.inventori)) {
    const existing = state.get('inventory') || [];
    const map = new Map(existing.map(x => [String(x.id), x]));
    data.inventori.forEach(item => map.set(String(item.id), item));
    state.set('inventory', Array.from(map.values()));
  }

    if (Array.isArray(data.stock_mutations)) {
    const existing = state.get('stockMutations') || [];
    const map = new Map(existing.map(x => [String(x.mutation_id), x]));
    data.stock_mutations.forEach(m => map.set(String(m.mutation_id), m));
    state.set('stockMutations', Array.from(map.values()));
  }

  if (Array.isArray(data.transaksi)) {
    const existing = state.get('transactions') || [];
    const map = new Map(existing.map(x => [String(x.tx_id), x]));
    data.transaksi.forEach(tx => map.set(String(tx.tx_id), tx));
    state.set('transactions', Array.from(map.values()));
  }

  if (Array.isArray(data.kulakan)) {
    const existing = state.get('kulakan') || [];
    const map = new Map(existing.map(x => [String(x.kulakan_id), x]));
    data.kulakan.forEach(k => map.set(String(k.kulakan_id), k));
    state.set('kulakan', Array.from(map.values()));
  }

  if (Array.isArray(data.pesanan)) {
    const existing = state.get('pesanan') || [];
    const map = new Map(existing.map(x => [String(x.pesanan_id), x]));
    data.pesanan.forEach(p => map.set(String(p.pesanan_id), p));
    state.set('pesanan', Array.from(map.values()));
  }

  if (Array.isArray(data.employees) && data.employees.length > 0) {
    state.set('employees', data.employees);
  }

  if (data.settings && typeof data.settings === 'object') {
    state.set('settings', data.settings);
  }
}

// ============================================================
// BADGE — Update status indicator di app-bar
// ============================================================

function updateBadge() {
  const btn = document.getElementById('syncStatusBtn');
  const textEl = document.getElementById('syncStatusText');
  const iconSlot = document.getElementById('syncStatusIconSlot');
  if (!btn || !textEl) return;

  const pending = queue.getPendingCount();
  const failed = queue.getFailedCount();
  const needsAuth = queue.getNeedsAuthCount();
  const online = navigator.onLine;
  const lastSync = state.get('lastSyncAt');

  btn.classList.remove('is-syncing', 'is-pending', 'is-error', 'is-offline');

  let label, icon, cls;
  if (!state.isAuthenticated()) {
    cls = '';
    label = 'Belum login';
    icon = 'refresh-cw';
  } else if (!online) {
    cls = 'is-offline';
    label = pending > 0 ? `Offline (${pending})` : 'Offline';
    icon = 'wifi-off';
  } else if (isSyncing) {
    cls = 'is-syncing';
    label = 'Menyinkronkan...';
    icon = 'loader';
  } else if (needsAuth > 0) {
    cls = 'is-error';
    label = 'Login ulang';
    icon = 'alert-circle';
  } else if (failed > 0) {
    cls = 'is-error';
    label = `${failed} gagal`;
    icon = 'alert-triangle';
  } else if (pending > 0) {
    cls = 'is-pending';
    label = `${pending} antrean`;
    icon = 'loader';
  } else {
    label = lastSync ? 'Tersinkron' : 'Belum sinkron';
    icon = 'check-circle';
  }

  if (cls) btn.classList.add(cls);
  textEl.textContent = label;
  if (iconSlot) iconSlot.innerHTML = renderIcon(icon, { size: 14 });
  btn.title = `Status: ${label}. Klik untuk detail.`;
}

// ============================================================
// SYNC MODAL — Detail status
// ============================================================

function openSyncModal() {
  const summary = queue.getSummary();
  const items = queue.getAll();
  const lastSync = state.get('lastSyncAt');
  const syncMeta = state.get('syncMeta') || {};
  const online = navigator.onLine;

  const queueRows = Object.entries(summary.byQueue).map(([qKey, stats]) => `
    <div class="flex-between" style="padding:8px 0; border-bottom:1px solid var(--border);">
      <div>
        <strong>${escapeHtml(qKey)}</strong>
        <div style="font-size:0.8125rem; color:var(--text-secondary);">
          ${stats.pending} pending · ${stats.failed} gagal${stats.needsAuth > 0 ? ` · ${stats.needsAuth} perlu login` : ''}
        </div>
      </div>
    </div>
  `).join('');

  const failedItems = items.filter(x => x.status === 'failed' || x.needsAuth);
  const failedHtml = failedItems.length === 0
    ? '<p class="text-muted" style="font-size:0.875rem; margin:0;">✅ Tidak ada item gagal.</p>'
    : failedItems.map(item => `
        <div style="padding:10px; background:var(--danger-bg); border-radius:8px; margin-bottom:8px; border-left:3px solid var(--danger);">
          <div style="font-weight:600; font-size:0.875rem;">${escapeHtml(item.type)}</div>
          <div style="font-size:0.8125rem; color:var(--text-secondary); margin-top:2px;">
            <strong>${escapeHtml(item.lastError?.code || 'UNKNOWN')}</strong> — ${escapeHtml(item.lastError?.message || '')}
          </div>
          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">
            Percobaan: ${item.attempts}×
          </div>
          <div style="margin-top:8px; display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn-small btn-outline" data-retry="${escapeHtml(item.id)}">Coba lagi</button>
            <button type="button" class="btn-small btn-danger" data-delete="${escapeHtml(item.id)}">Hapus</button>
          </div>
        </div>
      `).join('');

  const content = `
    <div style="padding:12px; background:var(--surface-2); border-radius:10px; margin-bottom:16px;">
      <div class="flex-between" style="margin-bottom:8px;">
        <span class="text-secondary">Koneksi</span>
        <strong>${online ? '🟢 Online' : '🔴 Offline'}</strong>
      </div>
      <div class="flex-between" style="margin-bottom:8px;">
        <span class="text-secondary">Sinkron terakhir</span>
        <strong>${lastSync ? relativeTime(lastSync) : 'Belum pernah'}</strong>
      </div>
      <div class="flex-between">
        <span class="text-secondary">Antrean</span>
        <strong>${summary.pending} pending · ${summary.failed} gagal</strong>
      </div>
    </div>

    ${queueRows ? `<div style="margin-bottom:16px;"><h4 style="font-size:0.9375rem; margin-bottom:8px;">Detail Antrean</h4>${queueRows}</div>` : ''}

    <div>
      <h4 style="font-size:0.9375rem; margin-bottom:8px; ${failedItems.length > 0 ? 'color:var(--danger);' : ''}">
        Item Gagal (${failedItems.length})
      </h4>
      ${failedHtml}
    </div>
  `;

  const modal = openModal({
    title: 'Status Sinkronisasi',
    content,
    dismissible: true,
    actions: [
      { label: 'Tutup', variant: 'outline', onClick: () => {} },
      { label: 'Sinkron Sekarang', variant: 'primary', onClick: () => manualSync() }
    ]
  });

  if (!modal) return;

  // Wire retry/delete buttons
  modal.querySelectorAll('[data-retry]').forEach(btn => {
    btn.addEventListener('click', () => {
      queue.retryItem(btn.dataset.retry);
      closeModal();
      manualSync();
    });
  });
  modal.querySelectorAll('[data-delete]').forEach(btn => {
    btn.addEventListener('click', () => {
      queue.deleteItem(btn.dataset.delete);
      closeModal();
      openSyncModal();
    });
  });
}

async function manualSync() {
  const result = await doSync();
  if (result?.skipped === 'offline') {
    toastError('Perangkat offline. Data akan dikirim saat online.');
  } else if (result?.skipped === 'no-session') {
    toastError('Silakan login terlebih dahulu.');
  } else if (result?.error) {
    toastError(`Sinkronisasi gagal: ${result.error.message || result.error}`);
  } else if (result?.synced) {
    toastSuccess('Sinkronisasi selesai');
  }
}