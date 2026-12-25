// ============================================================
// STATE — App state in-memory + auto-persist ke localStorage
// ============================================================

import * as storage from './storage.js';
import { emit } from './events.js';

const _state = {};

/** Keys yang akan di-hydrate dari storage saat boot */
const HYDRATE_KEYS = [
  'session', 'inventory', 'transactions', 'kulakan', 'pesanan',
  'stockMutations', 'syncMeta', 'theme', 'lastSyncAt'
];

/** Baca state (shallow copy jika tanpa key) */
export function get(key) {
  if (key === undefined) return { ..._state };
  return _state[key];
}

/** Set state → persist → emit event */
export function set(key, value) {
  const prev = _state[key];
  _state[key] = value;
  try {
    storage.set(key, value);
  } catch (e) {
    console.warn('[state] gagal persist:', key, e);
  }
  emit(`state:${key}`, { value, prev });
  emit('state:change', { key, value, prev });
}

/** Update partial (shallow merge) */
export function patch(key, partial) {
  const prev = _state[key];
  const next = { ...(prev || {}), ...partial };
  set(key, next);
}

/** Hapus key */
export function clear(key) {
  delete _state[key];
  storage.remove(key);
  emit(`state:${key}`, { value: undefined, prev: undefined });
  emit('state:change', { key, value: undefined });
}

/** Load semua key dari localStorage ke memori — panggil sekali saat boot */
export function hydrate() {
  HYDRATE_KEYS.forEach(key => {
    const v = storage.get(key);
    if (v !== null && v !== undefined) {
      _state[key] = v;
    }
  });
  emit('state:hydrated', { ..._state });
}

// ============================================================
// Convenience helpers — sering dipakai modul
// ============================================================

export function isAuthenticated() {
  const s = _state.session;
  if (!s || !s.token) return false;
  if (s.expiresAt && new Date(s.expiresAt).getTime() < Date.now()) return false;
  return true;
}

export function isAdmin() {
  return _state.session?.user?.role === 'admin';
}

export function getUserName() {
  return _state.session?.user?.name || 'User';
}

export function getUserRole() {
  return _state.session?.user?.role || 'unknown';
}

export function getToken() {
  return _state.session?.token || null;
}

// ============================================================
// Array mutation helpers — untuk inventory, transactions, dll
// ============================================================

/** Tambah item ke array state (jika id sudah ada, replace) */
export function upsertArray(key, item, idField = 'id') {
  const arr = _state[key] || [];
  const idx = arr.findIndex(x => String(x[idField]) === String(item[idField]));
  let next;
  if (idx >= 0) {
    next = arr.slice();
    next[idx] = { ...arr[idx], ...item };
  } else {
    next = [...arr, item];
  }
  set(key, next);
  return item;
}

/** Hapus item dari array state berdasarkan idField */
export function removeFromArray(key, id, idField = 'id') {
  const arr = _state[key] || [];
  const next = arr.filter(x => String(x[idField]) !== String(id));
  if (next.length !== arr.length) {
    set(key, next);
    return true;
  }
  return false;
}

/** Cari item di array state */
export function findInArray(key, predicate) {
  const arr = _state[key] || [];
  return arr.find(predicate);
}

/** Cari item berdasarkan idField */
export function findById(key, id, idField = 'id') {
  return findInArray(key, x => String(x[idField]) === String(id));
}