/**
 * TSAMARA FLORIST v2 — BACKEND APPS SCRIPT (Code.gs)
 * 100% cocok dengan skema 11 tab Google Sheet v2 (SCHEMA_V2.md):
 *  1. Inventori (24 kol, A-X)
 *  2. Transaksi (21 kol, A-U)
 *  3. Detail Penjualan (13 kol, A-M)
 *  4. Keuangan Kios (11 kol, A-K)
 *  5. Tutup Kios (20 kol, A-T)
 *  6. Pesanan Customer (21 kol, A-U)
 *  7. Kulakan (15 kol, A-O)
 *  8. Mutasi Stok (12 kol, A-L)
 *  9. Akun (10 kol, A-J)  -- server-side only!
 * 10. Pengaturan (3 kol, A-C)
 * 11. Email Log (7 kol, A-G)
 *
 * Respons standar:
 *  Sukses: { ok: true, data: ... }
 *  Gagal : { ok: false, error: { code, message, details } }
 */

// ==================== KONSTANTA SKEMA ====================
const SHEETS = {
  INVENTORI: 'Inventori',
  TRANSAKSI: 'Transaksi',
  DETAIL: 'Detail Penjualan',
  KEUANGAN: 'Keuangan Kios',
  TUTUP_KIOS: 'Tutup Kios',
  PESANAN: 'Pesanan Customer',
  KULAKAN: 'Kulakan',
  MUTASI: 'Mutasi Stok',
  AKUN: 'Akun',
  PENGATURAN: 'Pengaturan',
  EMAIL_LOG: 'Email Log'
};

const COL_WIDTH = {
  INVENTORI: 24,
  TRANSAKSI: 21,
  DETAIL: 13,
  KEUANGAN: 11,
  TUTUP_KIOS: 20,
  PESANAN: 21,
  KULAKAN: 15,
  MUTASI: 12,
  AKUN: 10,
  PENGATURAN: 3,
  EMAIL_LOG: 7
};

const INV = {
  ID: 0, SKU: 1, NAME: 2, VARIAN: 3, NAMA_RESMI: 4, ALIAS: 5,
  KATEGORI: 6, SUBKATEGORI: 7, WADAH: 8, UKURAN: 9, GRADE: 10,
  HPP: 11, HARGA_JUAL: 12, HARGA_FLEKSIBEL: 13, STOK: 14, STOK_MIN: 15,
  SATUAN: 16, PENEMPATAN: 17, CAHAYA: 18, SIRAM: 19, BAHAN_WARNA: 20,
  CATATAN: 21, STATUS: 22, DIPERBARUI: 23
};

const TX = {
  ID: 0, NO_NOTA: 1, ID_SESI: 2, TANGGAL: 3, JAM: 4, ISO_DATE: 5,
  PETUGAS: 6, PELANGGAN: 7, EMAIL: 8, NO_WA: 9, SUBTOTAL: 10,
  DISKON_TIPE: 11, DISKON_NILAI: 12, DISKON_NOMINAL: 13, TOTAL_BAYAR: 14,
  METODE: 15, UANG_DITERIMA: 16, KEMBALIAN: 17, STATUS: 18,
  ID_PESANAN: 19, CATATAN: 20
};

const DTL = {
  ID_BARIS: 0, ID_TX: 1, ISO_DATE: 2, ID_TANAMAN: 3, SKU: 4, NAMA: 5,
  SATUAN: 6, QTY: 7, HPP: 8, HARGA_JUAL: 9, DISKON_ITEM: 10,
  TOTAL_ITEM: 11, KONDISI: 12
};

const KEU = {
  ID_KAS: 0, ID_SESI: 1, TANGGAL: 2, ISO_DATE: 3, KATEGORI: 4,
  AKUN_KAS: 5, DESKRIPSI: 6, DEBIT: 7, KREDIT: 8, ID_REF: 9, PETUGAS: 10
};

const TK = {
  ID_SESI: 0, TANGGAL: 1, JAM_BUKA: 2, JAM_TUTUP: 3, ISO_DATE: 4,
  PETUGAS: 5, UANG_SAKU: 6, TUNAI: 7, NON_TUNAI: 8, TOTAL_HASIL: 9,
  JML_TX: 10, TOTAL_PENGELUARAN: 11, TOTAL_SETOR: 12, SISA_SEHARUSNYA: 13,
  KAS_FISIK: 14, SELISIH: 15, TUJUAN_SISA: 16, RINCIAN: 17,
  STATUS_EMAIL: 18, WAKTU_EMAIL: 19
};

const PES = {
  ID: 0, PELANGGAN: 1, EMAIL: 2, NO_WA: 3, ID_TANAMAN: 4, ITEM: 5,
  QTY: 6, SATUAN: 7, HARGA_SATUAN: 8, TOTAL: 9, DP: 10, SISA: 11,
  STATUS_BAYAR: 12, TGL_AMBIL: 13, STATUS: 14, STOK_DIPOTONG: 15,
  ID_TX: 16, CATATAN: 17, WAKTU_ORDER: 18, WAKTU_SELESAI: 19, PETUGAS: 20
};

const KUL = {
  ID: 0, ID_TANAMAN: 1, ITEM: 2, QTY: 3, SATUAN: 4, HARGA_BELI: 5,
  TOTAL: 6, SUPPLIER: 7, STATUS: 8, MASUK_STOK: 9, ID_KAS: 10,
  TGL_CATAT: 11, TGL_BELI: 12, CATATAN: 13, PETUGAS: 14
};

const MUT = {
  ID: 0, ISO_DATE: 1, ID_TANAMAN: 2, SKU: 3, NAMA: 4, JENIS: 5,
  QTY_DELTA: 6, STOK_SEBELUM: 7, STOK_SESUDAH: 8, ID_REF: 9,
  CATATAN: 10, PETUGAS: 11
};

const AKUN = {
  ID: 0, NAMA: 1, USERNAME: 2, ROLE: 3, EMAIL: 4, PIN_HASH: 5,
  PIN_SALT: 6, STATUS: 7, LAST_LOGIN: 8, DIPERBARUI: 9
};

const CATEGORY_PREFIX = {
  'Tanaman Hias': 'TNM-',
  'Bibit Buah / Sayur': 'BBT-',
  'Pot & Wadah': 'POT-',
  'Media & Pupuk': 'MED-',
  'Aksesori': 'AKS-',
  'Paket / Jasa': 'PKT-'
};

const TOKEN_TTL_SECONDS = 8 * 3600; // 8 jam
const TZ = 'Asia/Jakarta';

// ==================== HTTP ROUTER ====================
function doGet(e) {
  let lock = null;
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const type = String(params.type || '');

    if (type === 'health') {
      return sendOk({
        status: 'ok',
        schema_version: '2',
        server_time: new Date().toISOString()
      });
    }

    if (type === 'auth_verify') {
      const session = getSessionFromToken_(params.token);
      if (!session) return sendOk({ valid: false });
      return sendOk({ valid: true, user: session.user, expiresAt: session.expiresAt });
    }

    // Semua endpoint data wajib login token valid
    const session = requireAuth_(params.token);

    lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) {
      return sendErr('LOCK_TIMEOUT', 'Server sedang sibuk, silakan coba lagi sebentar.');
    }

    if (type === 'sync_since') {
      return sendOk(handleSyncSince_(params.since || '', session));
    }
    if (type === 'inventory_list') {
      return sendOk({ inventori: readInventori_() });
    }
    if (type === 'recap_monthly') {
      return sendOk(handleRecapMonthly_(params.month || '', session));
    }

    return sendErr('UNKNOWN_ACTION', 'Parameter type tidak dikenal: ' + type);
  } catch (err) {
    return handleError_(err);
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

function doPost(e) {
  let lock = null;
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return sendErr('VALIDATION', 'Payload kosong.');
    }
    let body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (_) {
      return sendErr('VALIDATION', 'Format JSON tidak valid.');
    }

    const type = String(body.type || '');
    if (!type) return sendErr('VALIDATION', 'Field "type" wajib diisi.');

    // Endpoint publik (tanpa token)
    if (type === 'auth_login') {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(20000)) return sendErr('LOCK_TIMEOUT', 'Server sedang sibuk.');
      return sendOk(handleAuthLogin_(body));
    }

    if (type === 'auth_logout') {
      revokeToken_(body.token);
      return sendOk({ logged_out: true });
    }

    // Semua endpoint mutasi wajib token valid
    const session = requireAuth_(body.token);

    lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) {
      return sendErr('LOCK_TIMEOUT', 'Server sedang sibuk, silakan coba lagi.');
    }

    if (type === 'auth_change_pin') {
      requireAdmin_(session);
      return sendOk(handleChangePin_(body));
    }
    if (type === 'auth_employee_add') {
      requireAdmin_(session);
      return sendOk(handleEmployeeAdd_(body));
    }
    if (type === 'auth_employee_remove') {
      requireAdmin_(session);
      return sendOk(handleEmployeeRemove_(body));
    }
    if (type === 'inventory_upsert') {
      requireAdmin_(session);
      return sendOk(handleInventoryUpsert_(body, session));
    }
    if (type === 'inventory_stock_mutation') {
      requireAdmin_(session);
      return sendOk(handleStockMutation_(body, session));
    }
    if (type === 'transaction_upsert') {
      return sendOk(handleTransactionUpsert_(body, session));
    }
    if (type === 'transaction_void') {
      requireAdmin_(session);
      return sendOk(handleTransactionVoid_(body, session));
    }
    if (type === 'kulakan_upsert') {
      return sendOk(handleKulakanUpsert_(body, session));
    }
    if (type === 'pesanan_upsert') {
      return sendOk(handlePesananUpsert_(body, session));
    }
    if (type === 'shift_close') {
      return sendOk(handleShiftClose_(body, session));
    }
    if (type === 'email_send_receipt') {
      return sendOk(handleSendReceiptEmail_(body, session));
    }
    if (type === 'email_send_recap') {
      return sendOk(handleSendRecapEmail_(body, session));
    }

    return sendErr('UNKNOWN_ACTION', 'Tipe aksi tidak dikenal: ' + type);
  } catch (err) {
    return handleError_(err);
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

// ==================== RESPONSE HELPERS ====================
function sendOk(data) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, data: data || {} }))
    .setMimeType(ContentService.MimeType.JSON);
}

function sendErr(code, message, details) {
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: false,
      error: { code: code || 'SERVER_ERROR', message: String(message || 'Error'), details: details || null }
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function makeErr_(code, message, details) {
  const err = new Error(message);
  err.code = code;
  err.details = details || null;
  return err;
}

function handleError_(err) {
  const code = err && err.code ? err.code : 'SERVER_ERROR';
  const msg = err && err.message ? err.message : String(err);
  return sendErr(code, msg, err && err.details ? err.details : null);
}

// ==================== UTILITAS SHEET & DATA ====================
function ss_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw makeErr_('SHEET_MISSING', 'Tab "' + name + '" tidak ditemukan. Pastikan skema v2 sudah dijalankan.');
  return sh;
}

function getSettings_() {
  const sh = ss_().getSheetByName(SHEETS.PENGATURAN);
  const map = {};
  if (!sh || sh.getLastRow() < 2) return map;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
  rows.forEach(function(r) {
    const key = String(r[0] || '').trim();
    if (key) map[key] = String(r[1] !== null && r[1] !== undefined ? r[1] : '').trim();
  });
  return map;
}

function toIso_(v) {
  if (!v) return '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString();
  const s = String(v).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s;
  const d = new Date(s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? s : d.toISOString();
}

function formatDateId_(d) {
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const dt = (d instanceof Date) ? d : new Date(d);
  return days[dt.getDay()] + ', ' + dt.getDate() + ' ' + months[dt.getMonth()] + ' ' + dt.getFullYear();
}

function formatTimeId_(d) {
  return Utilities.formatDate((d instanceof Date) ? d : new Date(d), TZ, 'HH.mm');
}

function formatStamp_(d) {
  return Utilities.formatDate((d instanceof Date) ? d : new Date(d), TZ, 'yyyy-MM-dd HH:mm:ss');
}

function formatRp_(n) {
  const val = Math.round(Number(n) || 0);
  const sign = val < 0 ? '-' : '';
  return sign + 'Rp ' + Math.abs(val).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const cleaned = String(v || '').replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return isFinite(n) ? n : 0;
}

function generate13DigitId_(existingSet) {
  let id;
  do {
    id = String(Date.now()).slice(-10) + String(Math.floor(Math.random() * 1000)).padStart(3, '0');
  } while (existingSet && existingSet[id]);
  if (existingSet) existingSet[id] = true;
  return id;
}

function sha256Hex_(input) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(input), Utilities.Charset.UTF_8);
  return digest.map(function(b) {
    const v = b < 0 ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function hashPin_(pin, salt) {
  return sha256Hex_(salt + '::tsamara_v2::' + String(pin));
}

// ==================== AUTENTIKASI & AKUN ====================
/**
 * Jalankan manual sekali (atau otomatis dipanggil saat login pertama jika tab Akun kosong).
 * PIN default: Admin = 291078, Karyawan (Santi & Tinna) = 0901.
 * Segera ganti PIN lewat menu Akun & Hak Akses di aplikasi!
 */
function initDefaultAkun() {
  const sh = getSheet_(SHEETS.AKUN);
  if (sh.getLastRow() >= 2) return { seeded: false, message: 'Tab Akun sudah berisi data.' };

  const now = formatStamp_(new Date());
  const settings = getSettings_();
  const ownerEmail = settings.report_email || '';
  const defaults = [
    { id: 'usr-admin-01', nama: 'Admin Kios', username: 'admin', role: 'admin', email: ownerEmail, pin: '291078' },
    { id: 'usr-emp-01',   nama: 'Santi',      username: 'santi', role: 'karyawan', email: '', pin: '0901' },
    { id: 'usr-emp-02',   nama: 'Tinna',      username: 'tinna', role: 'karyawan', email: '', pin: '0901' }
  ];

  const rows = defaults.map(function(u) {
    const salt = Utilities.getUuid().slice(0, 16);
    return [u.id, u.nama, u.username, u.role, u.email, hashPin_(u.pin, salt), salt, 'Aktif', '', now];
  });

  sh.getRange(2, 1, rows.length, COL_WIDTH.AKUN).setValues(rows);
  return { seeded: true, count: rows.length };
}

function handleAuthLogin_(body) {
  const role = String(body.role || 'karyawan').toLowerCase() === 'admin' ? 'admin' : 'karyawan';
  const pin = String(body.pin || '').trim();
  const requestedName = String(body.name || '').trim();
  if (!pin) throw makeErr_('VALIDATION', 'PIN wajib diisi.');

  const sh = getSheet_(SHEETS.AKUN);
  if (sh.getLastRow() < 2) {
    initDefaultAkun();
  }

  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.AKUN).getValues();
  let matchedIdx = -1;
  let matchedRow = null;

  if (role === 'admin') {
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][AKUN.ROLE]).toLowerCase() === 'admin' && String(rows[i][AKUN.STATUS]) === 'Aktif') {
        const expected = String(rows[i][AKUN.PIN_HASH]);
        const salt = String(rows[i][AKUN.PIN_SALT]);
        if (hashPin_(pin, salt) === expected) {
          matchedIdx = i;
          matchedRow = rows[i];
          break;
        }
      }
    }
  } else {
    // Cocokkan nama karyawan (jika dipilih dari daftar), atau fallback PIN karyawan aktif untuk "Lainnya..."
    const activeEmps = [];
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][AKUN.ROLE]).toLowerCase() === 'karyawan' && String(rows[i][AKUN.STATUS]) === 'Aktif') {
        activeEmps.push({ idx: i, row: rows[i] });
      }
    }
    const byName = activeEmps.find(function(e) {
      return String(e.row[AKUN.NAMA]).toLowerCase() === requestedName.toLowerCase();
    });
    const candidates = byName ? [byName] : activeEmps;
    for (let j = 0; j < candidates.length; j++) {
      const c = candidates[j];
      if (hashPin_(pin, String(c.row[AKUN.PIN_SALT])) === String(c.row[AKUN.PIN_HASH])) {
        matchedIdx = c.idx;
        matchedRow = c.row;
        break;
      }
    }
  }

  if (!matchedRow) {
    throw makeErr_('AUTH_INVALID', role === 'admin' ? 'PIN Admin tidak sesuai.' : 'PIN Karyawan salah.');
  }

  const now = new Date();
  sh.getRange(matchedIdx + 2, AKUN.LAST_LOGIN + 1).setValue(formatStamp_(now));

  const displayName = (role === 'karyawan' && requestedName)
    ? requestedName
    : String(matchedRow[AKUN.NAMA]);

  const user = {
    id: String(matchedRow[AKUN.ID]),
    name: displayName,
    role: role,
    email: String(matchedRow[AKUN.EMAIL] || '')
  };

  const token = 'tk_' + Utilities.getUuid().replace(/-/g, '') + '_' + Date.now().toString(36);
  const expiresAt = new Date(now.getTime() + TOKEN_TTL_SECONDS * 1000).toISOString();
  const sessionData = { user: user, expiresAt: expiresAt };

  CacheService.getScriptCache().put('sess_' + token, JSON.stringify(sessionData), TOKEN_TTL_SECONDS);

  return {
    token: token,
    user: user,
    expiresAt: expiresAt,
    employees: getActiveEmployeeNames_()
  };
}

function getSessionFromToken_(token) {
  if (!token) return null;
  const raw = CacheService.getScriptCache().get('sess_' + String(token));
  if (!raw) return null;
  try {
    const sess = JSON.parse(raw);
    if (sess.expiresAt && new Date(sess.expiresAt).getTime() < Date.now()) return null;
    return sess;
  } catch (_) {
    return null;
  }
}

function requireAuth_(token) {
  if (!token) throw makeErr_('AUTH_MISSING', 'Sesi tidak ditemukan. Silakan login.');
  const sess = getSessionFromToken_(token);
  if (!sess) throw makeErr_('AUTH_INVALID', 'Sesi telah berakhir. Silakan login ulang.');
  return sess;
}

function requireAdmin_(session) {
  if (!session || !session.user || session.user.role !== 'admin') {
    throw makeErr_('FORBIDDEN', 'Aksi ini khusus Admin.');
  }
}

function revokeToken_(token) {
  if (!token) return;
  CacheService.getScriptCache().remove('sess_' + String(token));
}

function getActiveEmployeeNames_() {
  const sh = ss_().getSheetByName(SHEETS.AKUN);
  if (!sh || sh.getLastRow() < 2) return ['Santi', 'Tinna'];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.AKUN).getValues();
  return rows
    .filter(function(r) { return String(r[AKUN.ROLE]).toLowerCase() === 'karyawan' && String(r[AKUN.STATUS]) === 'Aktif' && r[AKUN.NAMA]; })
    .map(function(r) { return String(r[AKUN.NAMA]).trim(); });
}

function handleChangePin_(body) {
  const targetRole = String(body.targetRole || '').toLowerCase() === 'admin' ? 'admin' : 'karyawan';
  const newPin = String(body.newPin || '').trim();
  if (!/^\d{4,8}$/.test(newPin)) throw makeErr_('VALIDATION', 'PIN harus 4–8 digit angka.');

  const sh = getSheet_(SHEETS.AKUN);
  if (sh.getLastRow() < 2) initDefaultAkun();
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.AKUN).getValues();
  const now = formatStamp_(new Date());
  let updated = 0;

  rows.forEach(function(r, idx) {
    if (String(r[AKUN.ROLE]).toLowerCase() === targetRole && String(r[AKUN.STATUS]) === 'Aktif') {
      const salt = Utilities.getUuid().slice(0, 16);
      sh.getRange(idx + 2, AKUN.PIN_HASH + 1, 1, 2).setValues([[hashPin_(newPin, salt), salt]]);
      sh.getRange(idx + 2, AKUN.DIPERBARUI + 1).setValue(now);
      updated++;
    }
  });
  return { updated: updated, role: targetRole };
}

function handleEmployeeAdd_(body) {
  const name = String(body.name || '').trim();
  if (!name) throw makeErr_('VALIDATION', 'Nama karyawan wajib diisi.');

  const sh = getSheet_(SHEETS.AKUN);
  if (sh.getLastRow() < 2) initDefaultAkun();
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.AKUN).getValues();
  const existing = rows.findIndex(function(r) {
    return String(r[AKUN.ROLE]).toLowerCase() === 'karyawan' && String(r[AKUN.NAMA]).toLowerCase() === name.toLowerCase();
  });
  const now = formatStamp_(new Date());
  if (existing >= 0) {
    sh.getRange(existing + 2, AKUN.STATUS + 1).setValue('Aktif');
    sh.getRange(existing + 2, AKUN.DIPERBARUI + 1).setValue(now);
    return { added: true, reactivated: true, employees: getActiveEmployeeNames_() };
  }

  // Ambil PIN hash & salt karyawan aktif pertama agar karyawan baru bisa langsung login dengan PIN yang sama
  const refEmp = rows.find(function(r) { return String(r[AKUN.ROLE]).toLowerCase() === 'karyawan' && String(r[AKUN.STATUS]) === 'Aktif'; });
  let hash, salt;
  if (refEmp) {
    hash = String(refEmp[AKUN.PIN_HASH]);
    salt = String(refEmp[AKUN.PIN_SALT]);
  } else {
    salt = Utilities.getUuid().slice(0, 16);
    hash = hashPin_('0901', salt);
  }
  const id = 'usr-emp-' + Utilities.getUuid().slice(0, 8);
  const username = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  sh.appendRow([id, name, username, 'karyawan', '', hash, salt, 'Aktif', '', now]);
  return { added: true, employees: getActiveEmployeeNames_() };
}

function handleEmployeeRemove_(body) {
  const name = String(body.name || '').trim();
  if (!name) throw makeErr_('VALIDATION', 'Nama karyawan wajib diisi.');
  const active = getActiveEmployeeNames_();
  if (active.length <= 1) throw makeErr_('VALIDATION', 'Minimal harus ada 1 karyawan aktif.');

  const sh = getSheet_(SHEETS.AKUN);
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.AKUN).getValues();
  const now = formatStamp_(new Date());
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][AKUN.ROLE]).toLowerCase() === 'karyawan' && String(rows[i][AKUN.NAMA]).toLowerCase() === name.toLowerCase()) {
      sh.getRange(i + 2, AKUN.STATUS + 1).setValue('Nonaktif');
      sh.getRange(i + 2, AKUN.DIPERBARUI + 1).setValue(now);
      return { removed: true, employees: getActiveEmployeeNames_() };
    }
  }
  throw makeErr_('NOT_FOUND', 'Karyawan tidak ditemukan: ' + name);
}

// ==================== SYNC & READERS ====================
function handleSyncSince_(sinceIso, session) {
  const sinceMs = sinceIso ? (new Date(sinceIso).getTime() || 0) : 0;
  const serverTime = new Date().toISOString();
  const settings = getSettings_();

  const inventori = readInventori_();
  const transactions = readTransaksi_();
  const kulakan = readKulakan_();
  const pesanan = readPesanan_();
  const stockMutations = readMutasi_();

  // Delta filter ringan (inventori tetap dikirim penuh karena hanya ~157 item agar konsistensi stok selalu akurat)
  const filteredTx = sinceMs > 0
    ? transactions.filter(function(t) { return (new Date(t.iso_date).getTime() || 0) >= sinceMs - 86400000 || t.voided; })
    : transactions;

  return {
    server_time: serverTime,
    inventori: inventori,
    transaksi: filteredTx,
    kulakan: kulakan,
    pesanan: pesanan,
    stock_mutations: stockMutations.slice(-300),
    employees: getActiveEmployeeNames_(),
    settings: {
      store_name: settings.store_name || 'Tsamara Florist',
      store_address: settings.store_address || 'Timur, Makam Troloyo, Dusun Kepiting, Dinuk, Temon, Kec. Trowulan, Kabupaten Mojokerto, Jawa Timur 61362',
      store_phone: settings.store_phone || '0856-0407-2483',
      payment_methods: settings.payment_methods || 'Tunai,QRIS,Transfer',
      send_customer_receipt_email: settings.send_customer_receipt_email || 'Ya',
      allow_custom_item: settings.allow_custom_item || 'Ya',
      receipt_prefix: settings.receipt_prefix || 'TF',
      timezone: settings.timezone || 'Asia/Jakarta'
    },
    actor: session.user
  };
}

function readInventori_() {
  const sh = getSheet_(SHEETS.INVENTORI);
  if (sh.getLastRow() < 2) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.INVENTORI).getValues();
  return rows
    .filter(function(r) { return String(r[INV.ID] || '').trim() && String(r[INV.NAME] || '').trim(); })
    .map(function(r) {
      return {
        id: String(r[INV.ID]).trim(),
        sku: String(r[INV.SKU] || '').trim(),
        name: String(r[INV.NAME] || '').trim(),
        varian: String(r[INV.VARIAN] || '-').trim() || '-',
        nama_resmi: String(r[INV.NAMA_RESMI] || '-').trim() || '-',
        alias_pencarian: String(r[INV.ALIAS] || '-').trim() || '-',
        kategori_utama: String(r[INV.KATEGORI] || 'Tanaman Hias').trim(),
        subkategori: String(r[INV.SUBKATEGORI] || 'Lainnya').trim(),
        wadah: String(r[INV.WADAH] || '-').trim() || '-',
        ukuran: String(r[INV.UKURAN] || '-').trim() || '-',
        kondisi_grade: String(r[INV.GRADE] || 'Reguler').trim() || 'Reguler',
        hpp: num_(r[INV.HPP]),
        harga_jual: num_(r[INV.HARGA_JUAL]),
        harga_fleksibel: String(r[INV.HARGA_FLEKSIBEL] || 'Tidak').trim() === 'Ya' ? 'Ya' : 'Tidak',
        stok: num_(r[INV.STOK]),
        stok_minimum: num_(r[INV.STOK_MIN]),
        satuan: String(r[INV.SATUAN] || 'Pcs').trim(),
        penempatan: String(r[INV.PENEMPATAN] || '-').trim() || '-',
        kebutuhan_cahaya: String(r[INV.CAHAYA] || '-').trim() || '-',
        penyiraman: String(r[INV.SIRAM] || '-').trim() || '-',
        bahan_warna: String(r[INV.BAHAN_WARNA] || '-').trim() || '-',
        catatan: String(r[INV.CATATAN] || '-').trim() || '-',
        status: String(r[INV.STATUS] || 'Aktif').trim() === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        diperbarui: toIso_(r[INV.DIPERBARUI])
      };
    });
}

function readTransaksi_() {
  const txSh = getSheet_(SHEETS.TRANSAKSI);
  const dtlSh = getSheet_(SHEETS.DETAIL);
  if (txSh.getLastRow() < 2) return [];

  const itemsByTx = {};
  if (dtlSh.getLastRow() >= 2) {
    const dRows = dtlSh.getRange(2, 1, dtlSh.getLastRow() - 1, COL_WIDTH.DETAIL).getValues();
    dRows.forEach(function(d) {
      const txId = String(d[DTL.ID_TX] || '').trim();
      if (!txId) return;
      if (!itemsByTx[txId]) itemsByTx[txId] = [];
      itemsByTx[txId].push({
        line_id: String(d[DTL.ID_BARIS] || ''),
        variant_id: String(d[DTL.ID_TANAMAN] || ''),
        sku: String(d[DTL.SKU] || ''),
        name: String(d[DTL.NAMA] || ''),
        satuan: String(d[DTL.SATUAN] || 'Pcs'),
        qty: num_(d[DTL.QTY]),
        hpp: num_(d[DTL.HPP]),
        price: num_(d[DTL.HARGA_JUAL]),
        diskon_item: num_(d[DTL.DISKON_ITEM]),
        total: num_(d[DTL.TOTAL_ITEM]),
        condition_note: String(d[DTL.KONDISI] || '')
      });
    });
  }

  const rows = txSh.getRange(2, 1, txSh.getLastRow() - 1, COL_WIDTH.TRANSAKSI).getValues();
  return rows
    .filter(function(r) { return String(r[TX.ID] || '').trim(); })
    .map(function(r) {
      const id = String(r[TX.ID]).trim();
      const status = String(r[TX.STATUS] || 'LUNAS').trim().toUpperCase();
      return {
        tx_id: id,
        no_nota: String(r[TX.NO_NOTA] || ''),
        id_sesi: String(r[TX.ID_SESI] || ''),
        date_str: String(r[TX.TANGGAL] || ''),
        time_str: String(r[TX.JAM] || ''),
        iso_date: toIso_(r[TX.ISO_DATE]),
        petugas: String(r[TX.PETUGAS] || ''),
        customers: String(r[TX.PELANGGAN] || ''),
        email: String(r[TX.EMAIL] || ''),
        no_wa: String(r[TX.NO_WA] || ''),
        subtotal: num_(r[TX.SUBTOTAL]),
        diskon_tipe: String(r[TX.DISKON_TIPE] || 'Nominal'),
        diskon_nilai: num_(r[TX.DISKON_NILAI]),
        diskon: num_(r[TX.DISKON_NOMINAL]),
        final_total: num_(r[TX.TOTAL_BAYAR]),
        payment_method: String(r[TX.METODE] || 'Tunai'),
        uang_diterima: num_(r[TX.UANG_DITERIMA]),
        kembalian: num_(r[TX.KEMBALIAN]),
        status: status,
        voided: status === 'VOID' || status === 'RETUR',
        void_reason: status === 'VOID' || status === 'RETUR' ? String(r[TX.CATATAN] || '') : '',
        id_pesanan: String(r[TX.ID_PESANAN] || ''),
        catatan: String(r[TX.CATATAN] || ''),
        items: itemsByTx[id] || []
      };
    });
}

function readKulakan_() {
  const sh = getSheet_(SHEETS.KULAKAN);
  if (sh.getLastRow() < 2) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.KULAKAN).getValues();
  return rows
    .filter(function(r) { return String(r[KUL.ID] || '').trim() && String(r[KUL.ITEM] || '').trim(); })
    .map(function(r) {
      return {
        kulakan_id: String(r[KUL.ID]).trim(),
        id_tanaman: String(r[KUL.ID_TANAMAN] || ''),
        nama: String(r[KUL.ITEM] || '').trim(),
        jumlah: num_(r[KUL.QTY]),
        satuan: String(r[KUL.SATUAN] || 'Pcs'),
        harga_beli: num_(r[KUL.HARGA_BELI]),
        total_belanja: num_(r[KUL.TOTAL]),
        supplier: String(r[KUL.SUPPLIER] || ''),
        checked: String(r[KUL.STATUS] || 'BELUM').toUpperCase() === 'SUDAH',
        masuk_stok: String(r[KUL.MASUK_STOK] || 'Tidak') === 'Ya',
        id_kas: String(r[KUL.ID_KAS] || ''),
        created_at: toIso_(r[KUL.TGL_CATAT]),
        tanggal_beli: toIso_(r[KUL.TGL_BELI]),
        deskripsi: String(r[KUL.CATATAN] || ''),
        petugas: String(r[KUL.PETUGAS] || '')
      };
    });
}

function readPesanan_() {
  const sh = getSheet_(SHEETS.PESANAN);
  if (sh.getLastRow() < 2) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.PESANAN).getValues();
  return rows
    .filter(function(r) { return String(r[PES.ID] || '').trim() && String(r[PES.PELANGGAN] || '').trim(); })
    .map(function(r) {
      const st = String(r[PES.STATUS] || 'BELUM').toUpperCase();
      return {
        pesanan_id: String(r[PES.ID]).trim(),
        customer: String(r[PES.PELANGGAN] || '').trim(),
        email: String(r[PES.EMAIL] || ''),
        no_wa: String(r[PES.NO_WA] || ''),
        id_tanaman: String(r[PES.ID_TANAMAN] || ''),
        tanaman: String(r[PES.ITEM] || ''),
        jumlah: num_(r[PES.QTY]),
        satuan: String(r[PES.SATUAN] || 'Pcs'),
        harga_satuan: num_(r[PES.HARGA_SATUAN]),
        total_harga: num_(r[PES.TOTAL]),
        dp: num_(r[PES.DP]),
        sisa_bayar: num_(r[PES.SISA]),
        status_bayar: String(r[PES.STATUS_BAYAR] || 'BELUM'),
        tanggal: r[PES.TGL_AMBIL] instanceof Date
          ? Utilities.formatDate(r[PES.TGL_AMBIL], TZ, 'yyyy-MM-dd')
          : String(r[PES.TGL_AMBIL] || ''),
        status: st === 'SELESAI' ? 'sudah' : (st === 'BATAL' ? 'batal' : (st === 'SIAP' ? 'siap' : 'belum')),
        stok_dipotong: String(r[PES.STOK_DIPOTONG] || 'Tidak') === 'Ya',
        id_transaksi: String(r[PES.ID_TX] || ''),
        deskripsi: String(r[PES.CATATAN] || ''),
        created_at: toIso_(r[PES.WAKTU_ORDER]),
        selesai_at: toIso_(r[PES.WAKTU_SELESAI]),
        petugas: String(r[PES.PETUGAS] || '')
      };
    });
}

function readMutasi_() {
  const sh = getSheet_(SHEETS.MUTASI);
  if (sh.getLastRow() < 2) return [];
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.MUTASI).getValues();
  return rows
    .filter(function(r) { return String(r[MUT.ID] || '').trim(); })
    .map(function(r) {
      return {
        mutation_id: String(r[MUT.ID]).trim(),
        iso_date: toIso_(r[MUT.ISO_DATE]),
        variant_id: String(r[MUT.ID_TANAMAN] || ''),
        sku: String(r[MUT.SKU] || ''),
        name: String(r[MUT.NAMA] || ''),
        reason: String(r[MUT.JENIS] || 'KOREKSI').toLowerCase(),
        delta: num_(r[MUT.QTY_DELTA]),
        before: num_(r[MUT.STOK_SEBELUM]),
        after: num_(r[MUT.STOK_SESUDAH]),
        ref_id: String(r[MUT.ID_REF] || ''),
        note: String(r[MUT.CATATAN] || ''),
        actor: String(r[MUT.PETUGAS] || '')
      };
    });
}

// ==================== INVENTORI & MUTASI STOK ====================
function handleInventoryUpsert_(body, session) {
  const ops = Array.isArray(body.ops) ? body.ops : [];
  if (!ops.length) throw makeErr_('VALIDATION', 'Daftar operasi inventori kosong.');

  const sh = getSheet_(SHEETS.INVENTORI);
  const existingRows = sh.getLastRow() >= 2
    ? sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.INVENTORI).getValues()
    : [];

  const rowIndexById = {};
  const usedIds = {};
  const skuOwner = {};
  existingRows.forEach(function(r, idx) {
    const id = String(r[INV.ID] || '').trim();
    const sku = String(r[INV.SKU] || '').trim().toUpperCase();
    if (id) { rowIndexById[id] = idx + 2; usedIds[id] = true; }
    if (sku) skuOwner[sku] = id;
  });

  const nowStr = formatStamp_(new Date());
  const results = [];

  ops.forEach(function(opObj) {
    const item = opObj.item || opObj;
    if (!item || typeof item !== 'object') throw makeErr_('VALIDATION', 'Item inventori tidak valid.');

    const kat = String(item.kategori_utama || '').trim();
    const prefix = CATEGORY_PREFIX[kat];
    if (!prefix) throw makeErr_('VALIDATION', 'Kategori tidak valid: ' + kat);

    const sku = String(item.sku || '').trim().toUpperCase();
    if (sku !== 'TNM-CUSTOM' && sku.indexOf(prefix) !== 0) {
      throw makeErr_('VALIDATION', 'SKU kategori "' + kat + '" harus diawali ' + prefix);
    }

    const name = String(item.name || '').trim();
    if (!name) throw makeErr_('VALIDATION', 'Nama Tampil wajib diisi.');

    const id = /^\d{13}$/.test(String(item.id || ''))
      ? String(item.id)
      : generate13DigitId_(usedIds);

    if (skuOwner[sku] && skuOwner[sku] !== id) {
      throw makeErr_('CONFLICT', 'SKU sudah dipakai oleh produk lain: ' + sku);
    }

    const row = [
      id,
      sku,
      name,
      String(item.varian || '-').trim() || '-',
      String(item.nama_resmi || '-').trim() || '-',
      String(item.alias_pencarian || '-').trim() || '-',
      kat,
      String(item.subkategori || 'Lainnya').trim() || 'Lainnya',
      String(item.wadah || '-').trim() || '-',
      String(item.ukuran || '-').trim() || '-',
      String(item.kondisi_grade || 'Reguler').trim() || 'Reguler',
      Math.max(0, num_(item.hpp)),
      Math.max(0, num_(item.harga_jual)),
      String(item.harga_fleksibel || 'Tidak') === 'Ya' ? 'Ya' : 'Tidak',
      Math.max(0, num_(item.stok)),
      Math.max(0, num_(item.stok_minimum)),
      String(item.satuan || 'Pcs').trim() || 'Pcs',
      String(item.penempatan || '-').trim() || '-',
      String(item.kebutuhan_cahaya || '-').trim() || '-',
      String(item.penyiraman || '-').trim() || '-',
      String(item.bahan_warna || '-').trim() || '-',
      String(item.catatan || '-').trim() || '-',
      String(item.status || 'Aktif') === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      nowStr
    ];

    const existingRow = rowIndexById[id];
    if (existingRow) {
      sh.getRange(existingRow, 1, 1, COL_WIDTH.INVENTORI).setValues([row]);
    } else {
      const nextRow = Math.max(sh.getLastRow() + 1, 2);
      sh.getRange(nextRow, 1, 1, 1).setNumberFormat('@');
      sh.getRange(nextRow, 1, 1, COL_WIDTH.INVENTORI).setValues([row]);
      rowIndexById[id] = nextRow;
    }
    skuOwner[sku] = id;
    results.push({ id: id, sku: sku, actor: session.user.name });
  });

  return { updated: results.length, items: results };
}

function mapReasonToJenis_(reason) {
  const r = String(reason || '').toLowerCase();
  if (r === 'barang_masuk' || r === 'masuk') return 'MASUK';
  if (r === 'transaksi' || r === 'jual') return 'JUAL';
  if (r === 'void' || r === 'retur') return 'RETUR';
  if (r === 'layu' || r === 'mati' || r === 'layu_mati') return 'LAYU_MATI';
  if (r === 'opname') return 'OPNAME';
  if (r === 'pindah_wadah') return 'PINDAH_WADAH';
  return 'KOREKSI';
}

function appendMutasi_(idTanaman, sku, nama, jenis, delta, before, after, refId, note, petugas) {
  const sh = getSheet_(SHEETS.MUTASI);
  const mutId = 'mut-' + Utilities.getUuid().slice(0, 12);
  sh.appendRow([
    mutId, new Date().toISOString(), String(idTanaman), String(sku), String(nama),
    jenis, delta, before, after, String(refId || ''), String(note || ''), String(petugas || '')
  ]);
  return mutId;
}

function handleStockMutation_(body, session) {
  const variantId = String(body.variant_id || '').trim();
  const delta = num_(body.delta);
  const reason = String(body.reason || 'koreksi');
  const note = String(body.note || '');
  const refId = String(body.ref_id || '');

  if (!variantId) throw makeErr_('VALIDATION', 'variant_id wajib diisi.');
  if (delta === 0) throw makeErr_('VALIDATION', 'Perubahan stok (delta) tidak boleh 0.');

  const sh = getSheet_(SHEETS.INVENTORI);
  if (sh.getLastRow() < 2) throw makeErr_('NOT_FOUND', 'Inventori kosong.');
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.INVENTORI).getValues();
  const idx = rows.findIndex(function(r) { return String(r[INV.ID]).trim() === variantId; });
  if (idx < 0) throw makeErr_('NOT_FOUND', 'Produk tidak ditemukan: ' + variantId);

  const row = rows[idx];
  if (String(row[INV.SKU]) === 'TNM-CUSTOM') {
    throw makeErr_('VALIDATION', 'Item TNM-CUSTOM tidak memiliki stok.');
  }

  const before = num_(row[INV.STOK]);
  const after = before + delta;
  if (after < 0) throw makeErr_('STOCK_INSUFFICIENT', 'Stok tidak mencukupi (sisa ' + before + ').');

  const sheetRow = idx + 2;
  sh.getRange(sheetRow, INV.STOK + 1).setValue(after);
  if (body.hpp !== undefined && num_(body.hpp) >= 0) {
    sh.getRange(sheetRow, INV.HPP + 1).setValue(num_(body.hpp));
  }
  sh.getRange(sheetRow, INV.DIPERBARUI + 1).setValue(formatStamp_(new Date()));

  const mutId = appendMutasi_(
    variantId, row[INV.SKU], row[INV.NAME], mapReasonToJenis_(reason),
    delta, before, after, refId, note, session.user.name
  );

  return { mutation_id: mutId, id: variantId, before: before, after: after };
}

// ==================== TRANSAKSI & VOID ====================
function handleTransactionUpsert_(body, session) {
  const tx = body.tx;
  if (!tx || !Array.isArray(tx.items) || tx.items.length === 0) {
    throw makeErr_('VALIDATION', 'Transaksi tidak memiliki item.');
  }

  const txId = String(tx.txId || ('tx-' + Utilities.getUuid()));
  const txSh = getSheet_(SHEETS.TRANSAKSI);
  const dtlSh = getSheet_(SHEETS.DETAIL);
  const invSh = getSheet_(SHEETS.INVENTORI);
  const keuSh = getSheet_(SHEETS.KEUANGAN);

  // Idempotency check
  if (txSh.getLastRow() >= 2) {
    const existingIds = txSh.getRange(2, TX.ID + 1, txSh.getLastRow() - 1, 1).getValues();
    if (existingIds.some(function(r) { return String(r[0]) === txId; })) {
      return { tx_id: txId, duplicate: true };
    }
  }

  // Validasi inventori & kumpulkan perubahan stok
  if (invSh.getLastRow() < 2) throw makeErr_('STOCK_INSUFFICIENT', 'Inventori server kosong.');
  const invRows = invSh.getRange(2, 1, invSh.getLastRow() - 1, COL_WIDTH.INVENTORI).getValues();
  const invMap = {};
  invRows.forEach(function(r, i) { invMap[String(r[INV.ID]).trim()] = { row: r, sheetRow: i + 2 }; });

  const stockPlan = {};
  tx.items.forEach(function(it) {
    const id = String(it.variant_id || it.id || '').trim();
    const qty = num_(it.qty);
    if (qty <= 0) throw makeErr_('VALIDATION', 'Jumlah item harus > 0.');
    const target = invMap[id];
    if (!target) throw makeErr_('NOT_FOUND', 'Produk tidak ditemukan di server: ' + (it.name || id));
    const sku = String(target.row[INV.SKU]);
    if (sku === 'TNM-CUSTOM') return;

    const prev = stockPlan[id] ? stockPlan[id].after : num_(target.row[INV.STOK]);
    if (prev < qty) {
      throw makeErr_('STOCK_INSUFFICIENT', 'Stok server tidak cukup untuk ' + target.row[INV.NAME] + ' (sisa ' + prev + ').');
    }
    stockPlan[id] = {
      sheetRow: target.sheetRow,
      sku: sku,
      name: String(target.row[INV.NAME]),
      before: stockPlan[id] ? stockPlan[id].before : prev,
      after: prev - qty,
      delta: (stockPlan[id] ? stockPlan[id].delta : 0) - qty
    };
  });

  const now = tx.isoDate ? new Date(tx.isoDate) : new Date();
  const isoDate = isNaN(now.getTime()) ? new Date().toISOString() : now.toISOString();
  const settings = getSettings_();
  const prefix = settings.receipt_prefix || 'TF';
  const dateCompact = Utilities.formatDate(now, TZ, 'yyyyMMdd');
  const idSesi = String(tx.idSesi || '').trim() || ('SESI-' + dateCompact);
  const noNota = tx.noNota || (prefix + '-' + dateCompact + '-' + txId.replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase());

  const subtotal = tx.items.reduce(function(s, it) { return s + (num_(it.qty) * num_(it.price) - num_(it.diskon_item)); }, 0);
  const diskonTipe = String(tx.diskonTipe || 'Nominal');
  const diskonNilai = num_(tx.diskonNilai !== undefined ? tx.diskonNilai : tx.diskon);
  const diskonNominal = num_(tx.diskon);
  const finalTotal = Math.max(0, num_(tx.finalTotal !== undefined ? tx.finalTotal : (subtotal - diskonNominal)));
  const metodeList = String(settings.payment_methods || 'Tunai,QRIS,Transfer').split(',').map(function(m) { return m.trim(); }).filter(Boolean);
  const metode = String(tx.paymentMethod || 'Tunai');
  if (metodeList.indexOf(metode) < 0) {
    throw makeErr_('VALIDATION', 'Metode pembayaran tidak valid: ' + metode);
  }
  const uangDiterima = metode === 'Tunai' ? num_(tx.cashReceived) : finalTotal;
  const kembalian = metode === 'Tunai' && num_(tx.cashReceived) > 0 ? Math.max(0, num_(tx.cashReceived) - finalTotal) : 0;

  // 1. Update stok + tulis Mutasi Stok
  const stamp = formatStamp_(new Date());
  Object.keys(stockPlan).forEach(function(id) {
    const p = stockPlan[id];
    invSh.getRange(p.sheetRow, INV.STOK + 1).setValue(p.after);
    invSh.getRange(p.sheetRow, INV.DIPERBARUI + 1).setValue(stamp);
    appendMutasi_(id, p.sku, p.name, 'JUAL', p.delta, p.before, p.after, txId, 'Penjualan ' + noNota, session.user.name);
  });

  // 2. Tulis Transaksi (1 baris = 1 nota, tanpa merged cells!)
  const txRow = [
    txId, noNota, idSesi, formatDateId_(now), formatTimeId_(now), isoDate,
    session.user.name, String(tx.customers || ''), String(tx.email || ''), String(tx.noWa || ''),
    subtotal, diskonTipe, diskonNilai, diskonNominal, finalTotal,
    metode, uangDiterima, kembalian, 'LUNAS', String(tx.idPesanan || ''), String(tx.catatan || '')
  ];
  const txNextRow = Math.max(txSh.getLastRow() + 1, 2);
  txSh.getRange(txNextRow, 1, 1, 3).setNumberFormat('@');
  txSh.getRange(txNextRow, 1, 1, COL_WIDTH.TRANSAKSI).setValues([txRow]);

  // 3. Tulis Detail Penjualan (1 baris = 1 item)
  const dtlRows = tx.items.map(function(it, idx) {
    const id = String(it.variant_id || it.id || '').trim();
    const invInfo = invMap[id] ? invMap[id].row : null;
    const hppSnap = invInfo ? num_(invInfo[INV.HPP]) : 0;
    const satuan = invInfo ? String(invInfo[INV.SATUAN]) : String(it.satuan || 'Pcs');
    const qty = num_(it.qty);
    const price = num_(it.price);
    const discItem = num_(it.diskon_item);
    return [
      'ln-' + txId.slice(-6) + '-' + (idx + 1),
      txId,
      isoDate,
      id,
      String(it.sku || (invInfo ? invInfo[INV.SKU] : '')),
      String(it.name || (invInfo ? invInfo[INV.NAME] : '')),
      satuan,
      qty,
      hppSnap,
      price,
      discItem,
      Math.max(0, qty * price - discItem),
      String(it.condition_note || '')
    ];
  });
  const dtlNextRow = Math.max(dtlSh.getLastRow() + 1, 2);
  dtlSh.getRange(dtlNextRow, 1, dtlRows.length, 2).setNumberFormat('@');
  dtlSh.getRange(dtlNextRow, 4, dtlRows.length, 1).setNumberFormat('@');
  dtlSh.getRange(dtlNextRow, 1, dtlRows.length, COL_WIDTH.DETAIL).setValues(dtlRows);

  // 4. Catat arus kas masuk ke Keuangan Kios (hanya Tunai yang masuk Tunai Laci!)
  if (metode === 'Tunai') {
    keuSh.appendRow([
      'kas-' + Utilities.getUuid().slice(0, 10),
      idSesi,
      formatDateId_(now),
      isoDate,
      'PENJUALAN_TUNAI',
      'Tunai Laci',
      'Penjualan ' + noNota + (tx.customers ? ' (' + tx.customers + ')' : ''),
      finalTotal,
      0,
      txId,
      session.user.name
    ]);
  }

  // 5. Kirim Email STRUK otomatis ke report_email (+ salinan pembeli jika diisi) tanpa menggagalkan transaksi
  let emailSent = false;
  try {
    const ownerEmail = String(settings.report_email || 'tinnaqurrata77@gmail.com').trim();
    if (ownerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
      const mailRes = sendReceiptEmailForTx_(txId, ownerEmail, session, settings);
      emailSent = Boolean(mailRes && mailRes.sent);
    }
    const custEmail = String(tx.email || '').trim();
    if (custEmail && settings.send_customer_receipt_email === 'Ya' && custEmail.toLowerCase() !== ownerEmail.toLowerCase() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(custEmail)) {
      sendReceiptEmailForTx_(txId, custEmail, session, settings);
    }
  } catch (_) {}

  return { tx_id: txId, no_nota: noNota, id_sesi: idSesi, email_sent: emailSent, duplicate: false };
}

function handleTransactionVoid_(body, session) {
  const txId = String(body.tx_id || '').trim();
  const reason = String(body.reason || 'Void oleh Admin').trim();
  if (!txId) throw makeErr_('VALIDATION', 'tx_id wajib diisi.');

  const txSh = getSheet_(SHEETS.TRANSAKSI);
  if (txSh.getLastRow() < 2) throw makeErr_('NOT_FOUND', 'Belum ada transaksi.');
  const txRows = txSh.getRange(2, 1, txSh.getLastRow() - 1, COL_WIDTH.TRANSAKSI).getValues();
  const idx = txRows.findIndex(function(r) { return String(r[TX.ID]).trim() === txId; });
  if (idx < 0) throw makeErr_('NOT_FOUND', 'Transaksi tidak ditemukan: ' + txId);

  const txRow = txRows[idx];
  const curStatus = String(txRow[TX.STATUS] || 'LUNAS').toUpperCase();
  if (curStatus === 'VOID' || curStatus === 'RETUR') {
    throw makeErr_('ALREADY_VOIDED', 'Transaksi sudah di-void sebelumnya.');
  }

  // Kembalikan stok dari Detail Penjualan
  const dtlSh = getSheet_(SHEETS.DETAIL);
  const invSh = getSheet_(SHEETS.INVENTORI);
  const invRows = invSh.getLastRow() >= 2
    ? invSh.getRange(2, 1, invSh.getLastRow() - 1, COL_WIDTH.INVENTORI).getValues()
    : [];
  const invMap = {};
  invRows.forEach(function(r, i) { invMap[String(r[INV.ID]).trim()] = { row: r, sheetRow: i + 2 }; });

  if (dtlSh.getLastRow() >= 2) {
    const dRows = dtlSh.getRange(2, 1, dtlSh.getLastRow() - 1, COL_WIDTH.DETAIL).getValues();
    const stamp = formatStamp_(new Date());
    dRows.forEach(function(d) {
      if (String(d[DTL.ID_TX]).trim() !== txId) return;
      const id = String(d[DTL.ID_TANAMAN]).trim();
      const qty = num_(d[DTL.QTY]);
      const sku = String(d[DTL.SKU] || '');
      if (sku === 'TNM-CUSTOM' || !invMap[id]) return;
      const target = invMap[id];
      const before = num_(target.row[INV.STOK]);
      const after = before + qty;
      invSh.getRange(target.sheetRow, INV.STOK + 1).setValue(after);
      invSh.getRange(target.sheetRow, INV.DIPERBARUI + 1).setValue(stamp);
      target.row[INV.STOK] = after;
      appendMutasi_(id, sku, target.row[INV.NAME], 'RETUR', qty, before, after, txId, 'Void: ' + reason, session.user.name);
    });
  }

  txSh.getRange(idx + 2, TX.STATUS + 1).setValue('VOID');
  txSh.getRange(idx + 2, TX.CATATAN + 1).setValue(reason);

  // Catat retur/void ke Keuangan Kios
  const metode = String(txRow[TX.METODE] || 'Tunai');
  const isCash = metode === 'Tunai';
  getSheet_(SHEETS.KEUANGAN).appendRow([
    'kas-' + Utilities.getUuid().slice(0, 10),
    String(txRow[TX.ID_SESI] || ''),
    formatDateId_(new Date()),
    new Date().toISOString(),
    'RETUR_CANCEL',
    isCash ? 'Tunai Laci' : 'QRIS / Bank',
    'Void ' + String(txRow[TX.NO_NOTA] || txId) + ': ' + reason,
    0,
    num_(txRow[TX.TOTAL_BAYAR]),
    txId,
    session.user.name
  ]);

  return { tx_id: txId, status: 'VOID' };
}

// ==================== KULAKAN & PESANAN ====================
function handleKulakanUpsert_(body, session) {
  const ops = Array.isArray(body.ops) ? body.ops : [];
  const sh = getSheet_(SHEETS.KULAKAN);
  const rows = sh.getLastRow() >= 2 ? sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.KULAKAN).getValues() : [];
  const rowById = {};
  rows.forEach(function(r, i) { if (r[KUL.ID]) rowById[String(r[KUL.ID])] = i + 2; });

  ops.forEach(function(entry) {
    const op = entry.op || 'upsert';
    const item = entry.item || entry;
    const id = String(item.kulakan_id || '').trim() || ('kul-' + Utilities.getUuid().slice(0, 10));

    if (op === 'delete') {
      if (rowById[id]) {
        sh.deleteRow(rowById[id]);
        delete rowById[id];
      }
      return;
    }

    const qty = Math.max(1, num_(item.jumlah));
    const hargaBeli = Math.max(0, num_(item.harga_beli));
    const checked = Boolean(item.checked);
    const nowStr = formatStamp_(new Date());
    const row = [
      id,
      String(item.id_tanaman || ''),
      String(item.nama || '').trim(),
      qty,
      String(item.satuan || 'Pcs'),
      hargaBeli,
      qty * hargaBeli,
      String(item.supplier || ''),
      checked ? 'SUDAH' : 'BELUM',
      item.masuk_stok ? 'Ya' : 'Tidak',
      String(item.id_kas || ''),
      item.created_at ? toIso_(item.created_at) : nowStr,
      checked ? (item.tanggal_beli || nowStr) : '',
      String(item.deskripsi || ''),
      session.user.name
    ];

    if (rowById[id]) {
      sh.getRange(rowById[id], 1, 1, COL_WIDTH.KULAKAN).setValues([row]);
    } else {
      const next = Math.max(sh.getLastRow() + 1, 2);
      sh.getRange(next, 1, 1, 2).setNumberFormat('@');
      sh.getRange(next, 1, 1, COL_WIDTH.KULAKAN).setValues([row]);
      rowById[id] = next;
    }
  });

  return { updated: ops.length };
}

function handlePesananUpsert_(body, session) {
  const ops = Array.isArray(body.ops) ? body.ops : [];
  const sh = getSheet_(SHEETS.PESANAN);
  const rows = sh.getLastRow() >= 2 ? sh.getRange(2, 1, sh.getLastRow() - 1, COL_WIDTH.PESANAN).getValues() : [];
  const rowById = {};
  rows.forEach(function(r, i) { if (r[PES.ID]) rowById[String(r[PES.ID])] = i + 2; });

  ops.forEach(function(entry) {
    const op = entry.op || 'upsert';
    const item = entry.item || entry;
    const id = String(item.pesanan_id || '').trim() || ('pes-' + Utilities.getUuid().slice(0, 10));

    if (op === 'delete') {
      if (rowById[id]) {
        sh.deleteRow(rowById[id]);
        delete rowById[id];
      }
      return;
    }

    const qty = Math.max(1, num_(item.jumlah));
    const hargaSatuan = Math.max(0, num_(item.harga_satuan));
    const total = num_(item.total_harga) || (qty * hargaSatuan);
    const dp = Math.max(0, num_(item.dp));
    const sisa = Math.max(0, total - dp);
    const statusRaw = String(item.status || 'belum').toLowerCase();
    const statusSheet = statusRaw === 'sudah' ? 'SELESAI' : (statusRaw === 'batal' ? 'BATAL' : (statusRaw === 'siap' ? 'SIAP' : 'BELUM'));
    const statusBayar = total > 0 && sisa === 0 ? 'LUNAS' : (dp > 0 ? 'DP' : 'BELUM');

    const row = [
      id,
      String(item.customer || '').trim(),
      String(item.email || ''),
      String(item.no_wa || ''),
      String(item.id_tanaman || ''),
      String(item.tanaman || '').trim(),
      qty,
      String(item.satuan || 'Pcs'),
      hargaSatuan,
      total,
      dp,
      sisa,
      item.status_bayar || statusBayar,
      String(item.tanggal || ''),
      statusSheet,
      item.stok_dipotong ? 'Ya' : 'Tidak',
      String(item.id_transaksi || ''),
      String(item.deskripsi || ''),
      item.created_at ? toIso_(item.created_at) : new Date().toISOString(),
      statusSheet === 'SELESAI' ? (item.selesai_at ? toIso_(item.selesai_at) : new Date().toISOString()) : '',
      session.user.name
    ];

    if (rowById[id]) {
      sh.getRange(rowById[id], 1, 1, COL_WIDTH.PESANAN).setValues([row]);
    } else {
      const next = Math.max(sh.getLastRow() + 1, 2);
      sh.getRange(next, 1, 1, 1).setNumberFormat('@');
      sh.getRange(next, 5, 1, 1).setNumberFormat('@');
      sh.getRange(next, 1, 1, COL_WIDTH.PESANAN).setValues([row]);
      rowById[id] = next;
    }
  });

  return { updated: ops.length };
}

// ==================== TUTUP SHIFT & MAILAPP ====================
function handleShiftClose_(body, session) {
  const c = body.close || {};
  const parsedNow = c.isoDate ? new Date(c.isoDate) : new Date();
  const now = isNaN(parsedNow.getTime()) ? new Date() : parsedNow;
  const isoDate = now.toISOString();
  const dateCompact = Utilities.formatDate(now, TZ, 'yyyyMMdd');
  const idSesi = String(c.idSesi || '').trim() || ('SESI-' + dateCompact);

  const tkSh = getSheet_(SHEETS.TUTUP_KIOS);
  const keuSh = getSheet_(SHEETS.KEUANGAN);

  if (tkSh.getLastRow() >= 2) {
    const ids = tkSh.getRange(2, TK.ID_SESI + 1, tkSh.getLastRow() - 1, 1).getValues();
    if (ids.some(function(r) { return String(r[0]) === idSesi; })) {
      return { id_sesi: idSesi, duplicate: true };
    }
  }

  const modal = Math.max(0, num_(c.modal));
  const tunai = Math.max(0, num_(c.penghasilanTunai !== undefined ? c.penghasilanTunai : c.penghasilan));
  const nonTunai = Math.max(0, num_(c.penghasilanNonTunai));
  const totalHasil = tunai + nonTunai;
  const jmlTx = Math.max(0, num_(c.txCount));
  const pengeluaranList = Array.isArray(c.pengeluaran) ? c.pengeluaran : [];

  let totalOps = 0;
  let totalSetor = 0;
  const rincianArr = [];
  pengeluaranList.forEach(function(p) {
    const nom = Math.max(0, num_(p.nominal));
    if (nom <= 0) return;
    if (String(p.kategori || '') === 'setor_pemilik') totalSetor += nom;
    else totalOps += nom;
    rincianArr.push((p.nama || 'Pengeluaran') + ': ' + formatRp_(nom));
  });

  const sisaSeharusnya = modal + tunai - totalOps - totalSetor;
  const kasFisik = (c.kasFisik !== null && c.kasFisik !== undefined && c.kasFisik !== '') ? num_(c.kasFisik) : sisaSeharusnya;
  const selisih = kasFisik - sisaSeharusnya;
  const tujuan = c.opsi === 'kios' ? 'Ditinggal di Kios' : 'Dibawa Pulang';

  // Catat ke Keuangan Kios
  if (modal > 0) {
    keuSh.appendRow(['kas-' + Utilities.getUuid().slice(0, 10), idSesi, formatDateId_(now), isoDate, 'MODAL_AWAL', 'Tunai Laci', 'Modal awal shift ' + session.user.name, modal, 0, idSesi, session.user.name]);
  }
  pengeluaranList.forEach(function(p) {
    const nom = Math.max(0, num_(p.nominal));
    if (nom <= 0) return;
    const isSetor = String(p.kategori || '') === 'setor_pemilik';
    keuSh.appendRow([
      'kas-' + Utilities.getUuid().slice(0, 10), idSesi, formatDateId_(now), isoDate,
      isSetor ? 'SETOR_PEMILIK' : 'OPERASIONAL', 'Tunai Laci',
      String(p.nama || (isSetor ? 'Setor Pemilik' : 'Pengeluaran')), 0, nom, idSesi, session.user.name
    ]);
  });

  // Kirim Email Laporan Tutup Kios via MailApp
  const settings = getSettings_();
  const targetEmail = String(settings.report_email || '').trim();
  let emailSent = false;
  let emailStatus = 'DILEWATI';
  let emailError = '';
  let emailTime = '';

  if (targetEmail && targetEmail.indexOf('ganti-dengan-email') < 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    const subject = '[Tsamara Florist] Laporan Tutup Shift — ' + formatDateId_(now);
    const lowStock = (settings.send_low_stock_alert === 'Ya')
      ? readInventori_().filter(function(i) { return i.status === 'Aktif' && i.sku !== 'TNM-CUSTOM' && i.stok <= i.stok_minimum; })
      : [];
    const htmlBody = buildShiftReportHtml_({
      storeName: settings.store_name || 'Tsamara Florist',
      date: formatDateId_(now),
      time: formatTimeId_(now),
      petugas: session.user.name,
      modal: modal,
      tunai: tunai,
      nonTunai: nonTunai,
      totalHasil: totalHasil,
      jmlTx: jmlTx,
      totalOps: totalOps,
      totalSetor: totalSetor,
      sisaSeharusnya: sisaSeharusnya,
      kasFisik: kasFisik,
      selisih: selisih,
      tujuan: tujuan,
      rincian: rincianArr,
      lowStock: lowStock
    });

    const mailRes = sendMailWithLog_('TUTUP_KIOS', targetEmail, subject, htmlBody, idSesi);
    emailSent = mailRes.sent;
    emailStatus = mailRes.sent ? 'TERKIRIM' : 'GAGAL';
    emailError = mailRes.error || '';
    if (mailRes.sent) emailTime = formatStamp_(new Date());
  }

  const nextRow = Math.max(tkSh.getLastRow() + 1, 2);
  tkSh.getRange(nextRow, 1, 1, 1).setNumberFormat('@');
  tkSh.getRange(nextRow, 1, 1, COL_WIDTH.TUTUP_KIOS).setValues([[
    idSesi, formatDateId_(now), '', formatTimeId_(now), isoDate, session.user.name,
    modal, tunai, nonTunai, totalHasil, jmlTx, totalOps, totalSetor,
    sisaSeharusnya, kasFisik, selisih, tujuan, rincianArr.join(' | ') || '-',
    emailStatus, emailTime
  ]]);

  return { id_sesi: idSesi, email_sent: emailSent, email_status: emailStatus, email_error: emailError };
}

function handleSendReceiptEmail_(body, session) {
  const txId = String(body.tx_id || '').trim();
  const to = String(body.to || '').trim();
  if (!txId) throw makeErr_('VALIDATION', 'tx_id wajib diisi.');
  const settings = getSettings_();
  const targetEmail = to || String(settings.report_email || 'tinnaqurrata77@gmail.com').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) throw makeErr_('VALIDATION', 'Format email tidak valid.');
  return sendReceiptEmailForTx_(txId, targetEmail, session, settings);
}

function sendReceiptEmailForTx_(txId, to, session, settings) {
  settings = settings || getSettings_();
  const txList = readTransaksi_();
  const tx = txList.find(function(t) { return t.tx_id === txId; });
  if (!tx) throw makeErr_('NOT_FOUND', 'Transaksi belum ditemukan di server.');

  const storeName = settings.store_name || 'Tsamara Florist';
  const storeAddress = settings.store_address || 'Timur, Makam Troloyo, Dusun Kepiting, Dinuk, Temon, Kec. Trowulan, Kabupaten Mojokerto, Jawa Timur 61362';
  const storePhone = settings.store_phone || '0856-0407-2483';
  const subject = 'Struk ' + storeName + ' — ' + (tx.no_nota || tx.tx_id);
  const itemsHtml = (tx.items || []).map(function(it) {
    return '<tr><td style="padding:6px 0;border-bottom:1px dashed #e5e7eb;">' +
      '<strong>' + it.name + '</strong>' + (it.sku ? ' <small style="color:#6b7280;">[' + it.sku + ']</small>' : '') +
      '<br><small style="color:#6b7280;">' + it.qty + ' ' + (it.satuan || '') + ' × ' + formatRp_(it.price) +
      (it.diskon_item > 0 ? ' (diskon item −' + formatRp_(it.diskon_item) + ')' : '') + '</small></td>' +
      '<td style="padding:6px 0;border-bottom:1px dashed #e5e7eb;text-align:right;font-weight:600;vertical-align:top;">' + formatRp_(it.total) + '</td></tr>';
  }).join('');

  const html = '<div style="font-family:Segoe UI,Roboto,sans-serif;max-width:460px;margin:0 auto;padding:18px;background:#f4f8f6;border-radius:16px;">' +
    '<div style="background:#ffffff;border-radius:12px;padding:20px;border:1px solid #d1e3db;">' +
    '<h2 style="margin:0 0 2px;color:#146346;">' + storeName + '</h2>' +
    '<p style="margin:0 0 10px;font-size:12px;color:#64748b;line-height:1.4;">' + storeAddress + '<br>Telp/WA: ' + storePhone + '</p>' +
    '<p style="margin:0 0 12px;font-size:13px;color:#334155;padding:8px 10px;background:#f1f5f3;border-radius:8px;">' +
    '<strong>No. Nota:</strong> ' + (tx.no_nota || tx.tx_id) + '<br>' +
    '<strong>Waktu:</strong> ' + tx.date_str + ', ' + tx.time_str + ' WIB<br>' +
    '<strong>Petugas:</strong> ' + (tx.petugas || (session && session.user ? session.user.name : '-')) + '<br>' +
    '<strong>Status:</strong> ' + (tx.status || 'LUNAS') +
    (tx.customers ? '<br><strong>Pembeli:</strong> ' + tx.customers : '') +
    (tx.no_wa ? '<br><strong>WA Pembeli:</strong> ' + tx.no_wa : '') +
    '</p>' +
    '<table style="width:100%;border-collapse:collapse;font-size:13px;">' + itemsHtml + '</table>' +
    '<div style="margin-top:12px;font-size:13px;">' +
    '<div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>' + formatRp_(tx.subtotal) + '</span></div>' +
    (tx.diskon > 0 ? '<div style="display:flex;justify-content:space-between;color:#dc2626;"><span>Diskon Nota</span><span>− ' + formatRp_(tx.diskon) + '</span></div>' : '') +
    '<div style="display:flex;justify-content:space-between;font-size:16px;font-weight:700;color:#146346;margin-top:6px;padding-top:6px;border-top:2px solid #146346;"><span>TOTAL BAYAR</span><span>' + formatRp_(tx.final_total) + '</span></div>' +
    '<div style="margin-top:6px;font-size:12px;color:#475569;">Metode: <strong>' + tx.payment_method + '</strong>' +
    (tx.uang_diterima > 0 && tx.payment_method === 'Tunai' ? ' · Uang Diterima: ' + formatRp_(tx.uang_diterima) + ' · Kembali: ' + formatRp_(tx.kembalian) : '') + '</div>' +
    '</div>' +
    '<p style="margin:14px 0 0;text-align:center;font-size:12px;color:#64748b;">Terima kasih telah berbelanja di ' + storeName + '!</p>' +
    '</div></div>';

  return sendMailWithLog_('STRUK', to, subject, html, txId);
}

// ==================== RECAP BULANAN ====================
function handleRecapMonthly_(monthParam, session) {
  const month = /^\d{4}-\d{2}$/.test(String(monthParam || ''))
    ? String(monthParam)
    : Utilities.formatDate(new Date(), TZ, 'yyyy-MM');

  const txList = readTransaksi_();
  const monthTx = txList.filter(function(t) {
    if (t.voided || String(t.status || '').toUpperCase() !== 'LUNAS') return false;
    if (!t.iso_date) return false;
    const d = new Date(t.iso_date);
    if (isNaN(d.getTime())) return false;
    return Utilities.formatDate(d, TZ, 'yyyy-MM') === month;
  });

  let omzetKotor = 0;
  let totalDiskon = 0;
  let omzetBersih = 0;
  let labaKotor = 0;
  let hasHppData = false;
  const metodeMap = { 'Tunai': 0, 'QRIS': 0, 'Transfer': 0 };
  const itemAgg = {};

  monthTx.forEach(function(t) {
    omzetKotor += num_(t.subtotal);
    totalDiskon += num_(t.diskon);
    omzetBersih += num_(t.final_total);
    const m = String(t.payment_method || 'Tunai');
    if (metodeMap[m] === undefined) metodeMap[m] = 0;
    metodeMap[m] += num_(t.final_total);

    (t.items || []).forEach(function(it) {
      const qty = num_(it.qty);
      const hpp = num_(it.hpp);
      const totalItem = num_(it.total);
      if (hpp > 0) hasHppData = true;
      labaKotor += (totalItem - hpp * qty);

      const key = String(it.sku || it.name || 'ITEM');
      if (!itemAgg[key]) itemAgg[key] = { sku: it.sku || '', name: it.name || key, qty: 0, total: 0 };
      itemAgg[key].qty += qty;
      itemAgg[key].total += totalItem;
    });
  });

  const topItems = Object.keys(itemAgg).map(function(k) { return itemAgg[k]; })
    .sort(function(a, b) { return b.qty - a.qty || b.total - a.total; })
    .slice(0, 5);

  // Arus kas dari Keuangan Kios bulan tersebut
  const keuSh = getSheet_(SHEETS.KEUANGAN);
  const kas = { penjualan_tunai: 0, operasional: 0, kulakan: 0, setor_pemilik: 0 };
  if (keuSh.getLastRow() >= 2) {
    const kRows = keuSh.getRange(2, 1, keuSh.getLastRow() - 1, COL_WIDTH.KEUANGAN).getValues();
    kRows.forEach(function(r) {
      const iso = toIso_(r[KEU.ISO_DATE]);
      if (!iso) return;
      const d = new Date(iso);
      if (isNaN(d.getTime()) || Utilities.formatDate(d, TZ, 'yyyy-MM') !== month) return;
      const kat = String(r[KEU.KATEGORI] || '').toUpperCase();
      if (kat === 'PENJUALAN_TUNAI') kas.penjualan_tunai += num_(r[KEU.DEBIT]);
      else if (kat === 'OPERASIONAL') kas.operasional += num_(r[KEU.KREDIT]);
      else if (kat === 'KULAKAN') kas.kulakan += num_(r[KEU.KREDIT]);
      else if (kat === 'SETOR_PEMILIK') kas.setor_pemilik += num_(r[KEU.KREDIT]);
    });
  }

  // Selisih kas dari Tutup Kios bulan tersebut
  const tkSh = getSheet_(SHEETS.TUTUP_KIOS);
  let totalSelisihKas = 0;
  if (tkSh.getLastRow() >= 2) {
    const tRows = tkSh.getRange(2, 1, tkSh.getLastRow() - 1, COL_WIDTH.TUTUP_KIOS).getValues();
    tRows.forEach(function(r) {
      const iso = toIso_(r[TK.ISO_DATE]);
      if (!iso) return;
      const d = new Date(iso);
      if (isNaN(d.getTime()) || Utilities.formatDate(d, TZ, 'yyyy-MM') !== month) return;
      totalSelisihKas += num_(r[TK.SELISIH]);
    });
  }

  // Stok kritis saat ini
  const inv = readInventori_().filter(function(i) { return i.status === 'Aktif' && i.sku !== 'TNM-CUSTOM' && i.stok_minimum > 0; });
  const stokHabis = inv.filter(function(i) { return i.stok === 0; }).length;
  const stokMenipis = inv.filter(function(i) { return i.stok > 0 && i.stok <= i.stok_minimum; }).length;

  return {
    month: month,
    tx_count: monthTx.length,
    omzet_kotor: omzetKotor,
    total_diskon: totalDiskon,
    omzet_bersih: omzetBersih,
    rata_rata_nota: monthTx.length > 0 ? Math.round(omzetBersih / monthTx.length) : 0,
    metode: metodeMap,
    kas: kas,
    selisih_kas: totalSelisihKas,
    top_items: topItems,
    stok_kritis: { habis: stokHabis, menipis: stokMenipis },
    hasHppData: hasHppData,
    laba_kotor: hasHppData ? labaKotor : 0
  };
}

function handleSendRecapEmail_(body, session) {
  const month = String(body.month || '').trim();
  const data = handleRecapMonthly_(month, session);
  const settings = getSettings_();
  const to = String(settings.report_email || 'tinnaqurrata77@gmail.com').trim();
  const storeName = settings.store_name || 'Tsamara Florist';
  const subject = '[' + storeName + '] Recap Bulanan ' + data.month;

  const topHtml = data.top_items.length
    ? '<ol style="margin:6px 0 0;padding-left:18px;font-size:13px;">' +
      data.top_items.map(function(i) { return '<li>' + i.name + ' — ' + i.qty + ' unit (' + formatRp_(i.total) + ')</li>'; }).join('') + '</ol>'
    : '<p style="font-size:13px;color:#64748b;">Belum ada data item.</p>';

  const html = '<div style="font-family:Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:18px;background:#f4f8f6;">' +
    '<div style="background:#ffffff;border-radius:14px;padding:22px;border:1px solid #d1e3db;">' +
    '<h2 style="margin:0 0 4px;color:#146346;">Recap Bulanan — ' + storeName + '</h2>' +
    '<p style="margin:0 0 14px;font-size:13px;color:#64748b;">Periode: <strong>' + data.month + '</strong> · Diminta oleh: ' + session.user.name + '</p>' +
    '<table style="width:100%;border-collapse:collapse;font-size:14px;">' +
    '<tr><td style="padding:4px 0;">Jumlah Transaksi</td><td style="text-align:right;font-weight:600;">' + data.tx_count + '</td></tr>' +
    '<tr><td style="padding:4px 0;">Omzet Kotor</td><td style="text-align:right;">' + formatRp_(data.omzet_kotor) + '</td></tr>' +
    '<tr><td style="padding:4px 0;">Total Diskon</td><td style="text-align:right;color:#dc2626;">− ' + formatRp_(data.total_diskon) + '</td></tr>' +
    '<tr><td style="padding:6px 0;font-weight:700;color:#146346;border-top:2px solid #146346;">Omzet Bersih</td><td style="padding:6px 0;text-align:right;font-weight:700;color:#146346;border-top:2px solid #146346;">' + formatRp_(data.omzet_bersih) + '</td></tr>' +
    '<tr><td style="padding:4px 0;">Rata-rata Nota</td><td style="text-align:right;">' + formatRp_(data.rata_rata_nota) + '</td></tr>' +
    '<tr><td style="padding:4px 0;">Tunai / QRIS / Transfer</td><td style="text-align:right;">' + formatRp_(data.metode.Tunai) + ' / ' + formatRp_(data.metode.QRIS) + ' / ' + formatRp_(data.metode.Transfer) + '</td></tr>' +
    '<tr><td style="padding:4px 0;">Arus Kas Keluar (Ops / Kulakan / Setor)</td><td style="text-align:right;">' + formatRp_(data.kas.operasional) + ' / ' + formatRp_(data.kas.kulakan) + ' / ' + formatRp_(data.kas.setor_pemilik) + '</td></tr>' +
    '<tr><td style="padding:4px 0;">Selisih Kas Tutup Shift</td><td style="text-align:right;">' + formatRp_(data.selisih_kas) + '</td></tr>' +
    (data.hasHppData ? '<tr><td style="padding:4px 0;font-weight:700;">Laba Kotor</td><td style="text-align:right;font-weight:700;color:#15803d;">' + formatRp_(data.laba_kotor) + '</td></tr>' : '') +
    '<tr><td style="padding:4px 0;">Stok Kritis Saat Ini</td><td style="text-align:right;">Habis: ' + data.stok_kritis.habis + ' · Menipis: ' + data.stok_kritis.menipis + '</td></tr>' +
    '</table>' +
    '<h4 style="margin:14px 0 4px;color:#146346;">Top 5 Barang Terlaris</h4>' + topHtml +
    '</div></div>';

  return sendMailWithLog_('RECAP_BULANAN', to, subject, html, data.month);
}

function sendMailWithLog_(tipe, to, subject, htmlBody, refId) {
  const logSh = getSheet_(SHEETS.EMAIL_LOG);
  const settings = getSettings_();
  const limit = num_(settings.email_daily_quota_limit) || 90;
  const remaining = MailApp.getRemainingDailyQuota();
  const logId = 'eml-' + Utilities.getUuid().slice(0, 10);

  if (remaining <= (100 - limit) && limit <= 100) {
    const errMsg = 'Kuota harian MailApp mendekati batas aman (sisa ' + remaining + ').';
    logSh.appendRow([logId, new Date().toISOString(), tipe, to, String(refId || ''), 'GAGAL', errMsg]);
    return { sent: false, error: errMsg };
  }

  try {
    MailApp.sendEmail({ to: to, subject: subject, htmlBody: htmlBody });
    logSh.appendRow([logId, new Date().toISOString(), tipe, to, String(refId || ''), 'TERKIRIM', '']);
    return { sent: true };
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    logSh.appendRow([logId, new Date().toISOString(), tipe, to, String(refId || ''), 'GAGAL', msg]);
    return { sent: false, error: msg };
  }
}

function buildShiftReportHtml_(d) {
  const rincianHtml = d.rincian.length
    ? '<ul style="margin:6px 0 0;padding-left:18px;font-size:13px;">' + d.rincian.map(function(x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'
    : '<p style="margin:4px 0 0;font-size:13px;color:#64748b;">Tidak ada pengeluaran.</p>';

  const lowStockHtml = d.lowStock.length
    ? (function() {
        const habis = d.lowStock.filter(function(i) { return i.stok_minimum > 0 && i.stok === 0; });
        const menipis = d.lowStock.filter(function(i) { return i.stok_minimum > 0 && i.stok > 0 && i.stok <= i.stok_minimum; });
        let out = '';
        if (habis.length) {
          out += '<h4 style="margin:14px 0 4px;color:#dc2626;">Stok Habis (' + habis.length + ')</h4><ul style="margin:0;padding-left:18px;font-size:13px;">' +
            habis.slice(0, 10).map(function(i) { return '<li>' + i.name + (i.varian && i.varian !== '-' ? ' · ' + i.varian : '') + '</li>'; }).join('') +
            (habis.length > 10 ? '<li><em>+ ' + (habis.length - 10) + ' lainnya</em></li>' : '') + '</ul>';
        }
        if (menipis.length) {
          out += '<h4 style="margin:14px 0 4px;color:#b45309;">Stok Menipis (' + menipis.length + ')</h4><ul style="margin:0;padding-left:18px;font-size:13px;">' +
            menipis.slice(0, 10).map(function(i) { return '<li>' + i.name + (i.varian && i.varian !== '-' ? ' · ' + i.varian : '') + ' — sisa ' + i.stok + ' ' + i.satuan + '</li>'; }).join('') +
            (menipis.length > 10 ? '<li><em>+ ' + (menipis.length - 10) + ' lainnya</em></li>' : '') + '</ul>';
        }
        return out;
      })()
    : '';

  return '<div style="font-family:Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:20px;background:#f4f8f6;">' +
    '<div style="background:#ffffff;border-radius:14px;padding:22px;border:1px solid #d1e3db;">' +
    '<h2 style="margin:0 0 4px;color:#1B5E43;">Laporan Tutup Shift — ' + d.storeName + '</h2>' +
    '<p style="margin:0 0 14px;font-size:13px;color:#64748b;">' + d.date + ' · ' + d.time + ' · Petugas: <strong>' + d.petugas + '</strong></p>' +
    '<table style="width:100%;border-collapse:collapse;font-size:14px;">' +
    '<tr><td style="padding:5px 0;">Jumlah Transaksi</td><td style="text-align:right;font-weight:600;">' + d.jmlTx + '</td></tr>' +
    '<tr><td style="padding:5px 0;">Modal Awal</td><td style="text-align:right;">' + formatRp_(d.modal) + '</td></tr>' +
    '<tr><td style="padding:5px 0;">Penghasilan Tunai</td><td style="text-align:right;">' + formatRp_(d.tunai) + '</td></tr>' +
    '<tr><td style="padding:5px 0;">Penghasilan Non-Tunai</td><td style="text-align:right;">' + formatRp_(d.nonTunai) + '</td></tr>' +
    '<tr><td style="padding:5px 0;font-weight:700;color:#1B5E43;">Total Penghasilan</td><td style="text-align:right;font-weight:700;color:#1B5E43;">' + formatRp_(d.totalHasil) + '</td></tr>' +
    '<tr><td style="padding:5px 0;">Pengeluaran Operasional</td><td style="text-align:right;color:#dc2626;">− ' + formatRp_(d.totalOps) + '</td></tr>' +
    '<tr><td style="padding:5px 0;">Setor Pemilik</td><td style="text-align:right;color:#b45309;">− ' + formatRp_(d.totalSetor) + '</td></tr>' +
    '<tr><td style="padding:7px 0;border-top:2px solid #1B5E43;font-weight:700;">Sisa Kas Laci (Seharusnya)</td><td style="padding:7px 0;border-top:2px solid #1B5E43;text-align:right;font-weight:700;">' + formatRp_(d.sisaSeharusnya) + '</td></tr>' +
    '<tr><td style="padding:5px 0;">Kas Fisik Aktual</td><td style="text-align:right;font-weight:600;">' + formatRp_(d.kasFisik) + '</td></tr>' +
    '<tr><td style="padding:5px 0;">Selisih Kas</td><td style="text-align:right;font-weight:700;color:' + (d.selisih === 0 ? '#15803d' : '#dc2626') + ';">' + (d.selisih === 0 ? 'Sesuai' : formatRp_(d.selisih)) + '</td></tr>' +
    '<tr><td style="padding:5px 0;">Tujuan Sisa Kas</td><td style="text-align:right;">' + d.tujuan + '</td></tr>' +
    '</table>' +
    '<h4 style="margin:16px 0 4px;color:#1B5E43;">Rincian Pengeluaran & Setor</h4>' + rincianHtml + lowStockHtml +
    '</div></div>';
}
