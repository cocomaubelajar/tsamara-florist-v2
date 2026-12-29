// ============================================================
// API — Fetch wrapper untuk Apps Script v2
// Format respons: {ok: true, data} atau {ok: false, error: {code, message}}
// ============================================================

import { WEBAPP_URL, MOCK_MODE } from './config.js';
import * as state from './state.js';

/**
 * Kode error yang layak di-retry otomatis oleh queue.
 * - Network/timeout/server → retry
 * - Validasi/bisnis → jangan retry, user action
 */
function isRetryable(code) {
  if (!code) return false;
  if (code === 'NETWORK') return true;
  if (code === 'LOCK_TIMEOUT') return true;
  if (code === 'SERVER_ERROR') return true;
  if (code.startsWith('HTTP_')) {
    const n = parseInt(code.slice(5), 10);
    return n >= 500 || n === 429 || n === 408;
  }
  // AUTH_* — bukan retryable (butuh re-login manual)
  // VALIDATION, NOT_FOUND, ALREADY_VOIDED, CONFLICT, STOCK_INSUFFICIENT → permanent
  return false;
}

function createApiError(code, message, details) {
  const err = new Error(message);
  err.code = code;
  err.details = details || null;
  err.retryable = isRetryable(code);
  return err;
}

/**
 * POST ke Web App. Return `data` dari envelope `{ok: true, data}`.
 * Throw error dengan `.code`, `.retryable`, `.details` kalau gagal.
 */
export async function apiPost(type, payload = {}) {
  const body = { type, ...payload };
  const token = state.getToken();
  if (token) body.token = token;

  if (MOCK_MODE) return mockPost(type, body);

  let response;
  try {
    response = await fetch(WEBAPP_URL, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    });
  } catch (e) {
    throw createApiError('NETWORK', 'Tidak dapat terhubung ke server. Periksa koneksi internet.');
  }

  let json;
  try {
    json = await response.json();
  } catch (e) {
    throw createApiError(
      `HTTP_${response.status}`,
      `Respons server tidak valid (HTTP ${response.status})`
    );
  }

  if (!json.ok) {
    const err = json.error || {};
    throw createApiError(
      err.code || 'UNKNOWN',
      err.message || 'Terjadi kesalahan pada server',
      err.details
    );
  }

  return json.data;
}

/**
 * GET ke Web App. Query params di-encode otomatis.
 * Token juga disertakan sebagai query param.
 */
export async function apiGet(type, params = {}) {
  const query = new URLSearchParams({ type, ...params });
  const token = state.getToken();
  if (token && !query.has('token')) query.set('token', token);
  query.set('_ts', String(Date.now())); // cache bust

  if (MOCK_MODE) return mockGet(type, params);

  const url = `${WEBAPP_URL}?${query.toString()}`;

  let response;
  try {
    response = await fetch(url, { method: 'GET', mode: 'cors', cache: 'no-store' });
  } catch (e) {
    throw createApiError('NETWORK', 'Tidak dapat terhubung ke server. Periksa koneksi internet.');
  }

  let json;
  try {
    json = await response.json();
  } catch (e) {
    throw createApiError(
      `HTTP_${response.status}`,
      `Respons server tidak valid (HTTP ${response.status})`
    );
  }

  if (!json.ok) {
    const err = json.error || {};
    throw createApiError(
      err.code || 'UNKNOWN',
      err.message || 'Terjadi kesalahan pada server',
      err.details
    );
  }

  return json.data;
}

// ============================================================
// MOCK (placeholder — implementasi lengkap di 3d)
// ============================================================

async function mockPost(type) {
  console.warn(`[api:MOCK] POST ${type} — mock belum diimplementasi penuh`);
  throw createApiError('MOCK_NOT_READY', 'Mock mode belum tersedia. Set MOCK_MODE=false di config.js');
}

async function mockGet(type) {
  console.warn(`[api:MOCK] GET ${type}`);
  throw createApiError('MOCK_NOT_READY', 'Mock mode belum tersedia. Set MOCK_MODE=false di config.js');
}

// ============================================================
// Convenience wrapper per domain — dipanggil dari modules
// ============================================================

export const auth = {
  login: (role, pin, name) => apiPost('auth_login', { role, pin, name }),
  logout: () => apiPost('auth_logout'),
  verify: () => apiGet('auth_verify'),
  changePin: (targetRole, newPin) => apiPost('auth_change_pin', { targetRole, newPin }),
  addEmployee: (name) => apiPost('auth_employee_add', { name }),
  removeEmployee: (name) => apiPost('auth_employee_remove', { name })
};

export const sync = {
  since: (sinceIso) => apiGet('sync_since', { since: sinceIso }),
  health: () => apiGet('health')
};

export const inventory = {
  upsert: (ops) => apiPost('inventory_upsert', { ops }),
  stockMutation: (payload) => apiPost('inventory_stock_mutation', payload),
  list: () => apiGet('inventory_list')
};

export const transaction = {
  upsert: (tx) => apiPost('transaction_upsert', { tx }),
  void: (txId, reason) => apiPost('transaction_void', { tx_id: txId, reason })
};

export const kulakan = {
  upsert: (ops) => apiPost('kulakan_upsert', { ops })
};

export const pesanan = {
  upsert: (ops) => apiPost('pesanan_upsert', { ops })
};

export const shift = {
  close: (close) => apiPost('shift_close', { close })
};

export const email = {
  sendReceipt: (txId, to) => apiPost('email_send_receipt', { tx_id: txId, to }),
  sendRecap: (month) => apiPost('email_send_recap', { month })
};

export const recap = {
  monthly: (month) => apiGet('recap_monthly', { month })
};