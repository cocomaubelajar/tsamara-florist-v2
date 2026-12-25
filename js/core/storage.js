// ============================================================
// STORAGE — localStorage wrapper + migrasi v1
// ============================================================

import {
  STORAGE_PREFIX,
  STORAGE_V1_BACKUP_PREFIX,
  V1_STORAGE_KEYS
} from './config.js';

/** Baca JSON dari localStorage v2 namespace */
export function get(key, fallback = null) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    console.warn('[storage] gagal baca:', key, e);
    return fallback;
  }
}

/** Tulis JSON ke localStorage v2 namespace */
export function set(key, value) {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.error('[storage] gagal tulis:', key, e);
    return false;
  }
}

/** Hapus key */
export function remove(key) {
  try {
    localStorage.removeItem(STORAGE_PREFIX + key);
    return true;
  } catch {
    return false;
  }
}

/** Hapus semua key v2 (hati-hati) */
export function clearAll() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) keys.push(k);
    }
    keys.forEach(k => localStorage.removeItem(k));
    return keys.length;
  } catch {
    return 0;
  }
}

/**
 * Migrasi v1 → v2.
 * Backup semua key `tsamara_*` ke `tsamara_v1_backup:*` lalu hapus.
 * Idempotent — aman dipanggil berulang kali.
 * @returns {string[]} daftar key v1 yang dimigrasi
 */
export function migrateFromV1() {
  const migrated = [];

  V1_STORAGE_KEYS.forEach(key => {
    const value = localStorage.getItem(key);
    if (value !== null) {
      try {
        localStorage.setItem(STORAGE_V1_BACKUP_PREFIX + key, value);
        localStorage.removeItem(key);
        migrated.push(key);
      } catch (e) {
        console.warn('[storage] gagal migrasi:', key, e);
      }
    }
  });

  if (migrated.length > 0) {
    console.info(`[storage] Migrasi v1 → v2: ${migrated.length} key dibackup`);
    migrated.forEach(k => console.info('  •', k));
  }

  return migrated;
}

/**
 * Cek apakah ada data v1 yang belum dimigrasi.
 */
export function hasV1Data() {
  return V1_STORAGE_KEYS.some(k => localStorage.getItem(k) !== null);
}

/**
 * Cek apakah v1 backup sudah ada (migration pernah jalan).
 */
export function hasV1Backup() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(STORAGE_V1_BACKUP_PREFIX)) return true;
    }
  } catch {}
  return false;
}