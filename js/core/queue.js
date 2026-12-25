// ============================================================
// QUEUE — Per-type offline queue, retry dengan backoff, auto-flush
// ============================================================

import {
  QUEUE_PRIORITY,
  BACKOFF_SCHEDULE_MS,
  AUTO_FLUSH_INTERVAL_MS
} from './config.js';
import * as storage from './storage.js';
import * as state from './state.js';
import * as api from './api.js';
import { emit, on } from './events.js';

const QUEUE_KEY = 'queue';

let isFlushing = false;
let autoFlushTimer = null;

// ============================================================
// PERSISTENCE
// ============================================================

function getAllItems() {
  return storage.get(QUEUE_KEY, []);
}

function saveAllItems(items) {
  storage.set(QUEUE_KEY, items);
  emit('queue:changed', { count: items.length });
}

function updateItem(updated) {
  const items = getAllItems();
  const idx = items.findIndex(x => x.id === updated.id);
  if (idx >= 0) {
    items[idx] = updated;
    saveAllItems(items);
  }
}

function removeItem(id) {
  const items = getAllItems();
  const next = items.filter(x => x.id !== id);
  if (next.length !== items.length) {
    saveAllItems(next);
    return true;
  }
  return false;
}

// ============================================================
// QUEUE KEY DERIVATION
// ============================================================

function deriveQueueKey(apiType) {
  if (apiType.startsWith('transaction_')) return 'transaction';
  if (apiType.startsWith('inventory_')) return 'inventory';
  if (apiType.startsWith('kulakan_')) return 'kulakan';
  if (apiType.startsWith('pesanan_')) return 'pesanan';
  if (apiType.startsWith('shift_')) return 'shift';
  if (apiType.startsWith('email_')) return 'email';
  return 'misc';
}

// ============================================================
// PUBLIC: ENQUEUE
// ============================================================

/**
 * Tambah operasi ke queue.
 * @param {string} type - API type (mis. 'transaction_upsert')
 * @param {object} payload - payload TANPA `type` dan `token` (diisi saat flush)
 * @returns {object} queue entry
 */
export function enqueue(type, payload) {
  const item = {
    id: 'q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
    queueKey: deriveQueueKey(type),
    type,
    payload,
    attempts: 0,
    lastAttemptAt: null,
    lastError: null,
    needsAuth: false,
    status: 'pending', // 'pending' | 'failed'
    createdAt: Date.now()
  };

  const items = getAllItems();
  items.push(item);
  saveAllItems(items);

  emit('queue:added', { item });
  return item;
}

// ============================================================
// PUBLIC: QUERY
// ============================================================

export function getPendingCount() {
  return getAllItems().filter(x => x.status !== 'failed' && !x.needsAuth).length;
}

export function getFailedCount() {
  return getAllItems().filter(x => x.status === 'failed').length;
}

export function getNeedsAuthCount() {
  return getAllItems().filter(x => x.needsAuth).length;
}

export function getTotalCount() {
  return getAllItems().length;
}

export function getItemsByQueue(queueKey) {
  return getAllItems().filter(x => x.queueKey === queueKey);
}

export function getAll() {
  return getAllItems();
}

/** Ringkasan per queue untuk UI */
export function getSummary() {
  const items = getAllItems();
  const byQueue = {};
  items.forEach(item => {
    if (!byQueue[item.queueKey]) {
      byQueue[item.queueKey] = { pending: 0, failed: 0, needsAuth: 0, total: 0 };
    }
    byQueue[item.queueKey].total++;
    if (item.needsAuth) byQueue[item.queueKey].needsAuth++;
    else if (item.status === 'failed') byQueue[item.queueKey].failed++;
    else byQueue[item.queueKey].pending++;
  });
  return {
    total: items.length,
    pending: items.filter(x => x.status !== 'failed' && !x.needsAuth).length,
    failed: items.filter(x => x.status === 'failed').length,
    needsAuth: items.filter(x => x.needsAuth).length,
    byQueue
  };
}

// ============================================================
// RETRY & BACKOFF
// ============================================================

function shouldRetry(item) {
  if (item.status === 'failed') return false;
  if (item.needsAuth) return false;
  if (item.attempts === 0) return true; // first try
  if (item.attempts >= BACKOFF_SCHEDULE_MS.length + 1) return false; // max attempts
  const wait = BACKOFF_SCHEDULE_MS[Math.min(item.attempts - 1, BACKOFF_SCHEDULE_MS.length - 1)];
  if (!item.lastAttemptAt) return true;
  return Date.now() - item.lastAttemptAt >= wait;
}

// ============================================================
// FLUSH
// ============================================================

/**
 * Proses queue: coba kirim setiap item sesuai prioritas.
 * Retry otomatis untuk error retryable, tandai failed untuk error permanen.
 * @returns {Promise<{synced: number, failed: number, needsAuth: boolean}>}
 */
export async function flush() {
  if (isFlushing) return { synced: 0, failed: 0, needsAuth: false, skipped: 'already-flushing' };

  if (!navigator.onLine) {
    emit('queue:offline');
    return { synced: 0, failed: 0, needsAuth: false, skipped: 'offline' };
  }

  if (!state.isAuthenticated()) {
    emit('queue:no-session');
    return { synced: 0, failed: 0, needsAuth: true, skipped: 'no-session' };
  }

  isFlushing = true;
  emit('queue:start');

  let synced = 0;
  let failed = 0;
  let needsAuth = false;

  try {
    for (const queueKey of QUEUE_PRIORITY) {
      if (needsAuth) break;

      const items = getAllItems().filter(x => x.queueKey === queueKey);

      for (const item of items) {
        if (!shouldRetry(item)) continue;

        try {
          const response = await api.apiPost(item.type, item.payload);
          removeItem(item.id);
          synced++;
          emit('queue:synced', { item, response });
        } catch (err) {
          item.attempts++;
          item.lastAttemptAt = Date.now();
          item.lastError = {
            code: err.code || 'UNKNOWN',
            message: err.message || String(err),
            retryable: Boolean(err.retryable)
          };

          if (err.code === 'AUTH_INVALID' || err.code === 'AUTH_MISSING') {
            item.needsAuth = true;
            needsAuth = true;
          } else if (!err.retryable) {
            item.status = 'failed';
          }

          updateItem(item);
          failed++;
          emit('queue:failed', { item, error: err });

          if (needsAuth) break;
        }
      }
    }
  } finally {
    isFlushing = false;
    emit('queue:end', { synced, failed, needsAuth });
  }

  return { synced, failed, needsAuth };
}

// ============================================================
// MANUAL ACTION — untuk failed items
// ============================================================

/**
 * Retry manual satu item (reset attempts & status).
 */
export function retryItem(id) {
  const items = getAllItems();
  const item = items.find(x => x.id === id);
  if (!item) return false;

  item.attempts = 0;
  item.lastAttemptAt = null;
  item.status = 'pending';
  item.needsAuth = false;
  item.lastError = null;
  updateItem(item);
  emit('queue:retry', { item });
  return true;
}

/**
 * Hapus item dari queue (misal user putuskan tidak jadi kirim).
 */
export function deleteItem(id) {
  const removed = removeItem(id);
  if (removed) emit('queue:deleted', { id });
  return removed;
}

/**
 * Hapus semua item yang status='failed'.
 */
export function deleteFailed() {
  const items = getAllItems();
  const next = items.filter(x => x.status !== 'failed');
  const count = items.length - next.length;
  if (count > 0) {
    saveAllItems(next);
    emit('queue:deleted-failed', { count });
  }
  return count;
}

/**
 * Reset flag needsAuth semua item (panggil setelah login sukses).
 */
export function clearNeedsAuth() {
  const items = getAllItems();
  let changed = 0;
  items.forEach(item => {
    if (item.needsAuth) {
      item.needsAuth = false;
      item.attempts = 0;
      item.lastAttemptAt = null;
      changed++;
    }
  });
  if (changed > 0) {
    saveAllItems(items);
    emit('queue:auth-cleared', { count: changed });
  }
  return changed;
}

// ============================================================
// AUTO FLUSH
// ============================================================

export function startAutoFlush() {
  if (autoFlushTimer) return;

  window.addEventListener('online', () => {
    emit('queue:online');
    flush().catch(e => console.warn('[queue] online flush error:', e));
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && getPendingCount() > 0) {
      flush().catch(e => console.warn('[queue] visibility flush error:', e));
    }
  });

  autoFlushTimer = setInterval(() => {
    if (getPendingCount() > 0 && navigator.onLine && state.isAuthenticated()) {
      flush().catch(e => console.warn('[queue] auto flush error:', e));
    }
  }, AUTO_FLUSH_INTERVAL_MS);

  console.info('[queue] auto-flush aktif (interval ' + (AUTO_FLUSH_INTERVAL_MS / 1000) + 's)');
}

export function stopAutoFlush() {
  if (autoFlushTimer) {
    clearInterval(autoFlushTimer);
    autoFlushTimer = null;
    console.info('[queue] auto-flush dihentikan');
  }
}

// ============================================================
// BOOT: hook ke auth login success
// ============================================================

on('auth:login-success', () => {
  const cleared = clearNeedsAuth();
  if (cleared > 0) console.info(`[queue] ${cleared} item dengan needsAuth di-reset`);
  setTimeout(() => {
    if (getPendingCount() > 0) {
      flush().catch(e => console.warn('[queue] post-login flush error:', e));
    }
  }, 500);
});