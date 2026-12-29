// ============================================================
// UTILS — Formatter, tanggal, ID, sanitasi
// ============================================================

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
                   'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** Format angka ke "Rp 1.234.567" */
export function formatRp(n) {
  return 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
}

/** Escape HTML entities */
export function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** "Senin, 15 Januari 2027" */
export function formatDateLong(d) {
  if (!(d instanceof Date)) d = new Date(d);
  if (isNaN(d.getTime())) return '';
  return `${DAYS_ID[d.getDay()]}, ${d.getDate()} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

/** "14.30" */
export function formatTime(d) {
  if (!(d instanceof Date)) d = new Date(d);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

/** "2027-01-15" */
export function formatDateKey(d) {
  if (!(d instanceof Date)) d = new Date(d);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parse entry.date_str "Senin, 15 Januari 2027" ke Date */
export function parseEntryDate(entry) {
  if (!entry) return new Date();
  if (entry.iso_date || entry.isoDate) {
    const p = new Date(entry.iso_date || entry.isoDate);
    if (!isNaN(p.getTime())) return p;
  }
  const dateStr = entry.date_str || entry.date || '';
  const datePart = (dateStr.split(',')[1] || dateStr).trim();
  const parts = datePart.split(/\s+/);
  if (parts.length >= 3) {
    const day = parseInt(parts[0], 10);
    const monthIdx = MONTHS_ID.findIndex(m => m.toLowerCase() === parts[1].toLowerCase());
    const year = parseInt(parts[2], 10);
    if (!isNaN(day) && monthIdx !== -1 && !isNaN(year)) {
      return new Date(year, monthIdx, day, 12, 0, 0);
    }
  }
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

/** Normalisasi nomor WA: "08123..." → "628123..." */
export function normalizeWaPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.substring(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

/** Untuk pencarian fuzzy: lowercase, hilangkan non-alfanumerik, normalisasi ejaan */
export function normalizeSearch(v) {
  return String(v || '')
    .toLowerCase()
    .replace(/th/g, 't')
    .replace(/ie/g, 'ea')
    .replace(/ou/g, 'u')
    .replace(/oe/g, 'u')
    .replace(/y/g, 'i')
    .replace(/c/g, 'k')
    .replace(/v/g, 'f')
    .replace(/[^a-z0-9]/g, '');
}

/** UUID-ish untuk ID lokal */
export function createUniqueId(prefix = 'id') {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') {
    return `${prefix}-${window.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Debounce — delay eksekusi fn sampai jeda ms tanpa panggilan */
export function debounce(fn, ms = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

/** Throttle — batasi eksekusi fn max 1× per ms */
export function throttle(fn, ms = 200) {
  let last = 0;
  return (...args) => {
    const now = Date.now();
    if (now - last >= ms) {
      last = now;
      fn(...args);
    }
  };
}

/** Promise sleep */
export function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

/** ISO string or "" */
export function toIso(v) {
  if (!v) return '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString();
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s;
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toISOString();
}

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Format tanggal pendek WIB: "Sel, 29 Des" */
export function formatTanggalPendek(d) {
  if (!(d instanceof Date)) d = new Date(d);
  if (isNaN(d.getTime())) return '';
  return `${SHORT_DAYS_ID[d.getDay()]}, ${d.getDate()} ${SHORT_MONTHS_ID[d.getMonth()]}`;
}

/**
 * Format waktu bersih zona Asia/Jakarta (tanpa detik / GMT+07:00 / ISO UTC):
 * - Hari ini: "17.55"
 * - Hari lain: "29 Des, 17.55"
 */
export function formatWaktuBersih(isoOrDate) {
  if (!isoOrDate) return '';
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (isNaN(d.getTime())) return '';
  try {
    const jam = new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta'
    }).format(d).replace(':', '.');
    const dateKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d);
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    if (dateKey === todayKey) return jam;
    const parts = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta'
    }).format(d);
    return `${parts}, ${jam}`;
  } catch (_) {
    return formatTime(d);
  }
}

/** Stub bersih untuk cetak thermal masa depan (belum ada printer Bluetooth) */
export function printReceipt(_tx) {
  return { ok: false, message: 'Printer belum diatur' };
}

/** Relative time: "2 mnt lalu" / "kemarin" */
export function relativeTime(isoString) {
  if (!isoString) return '';
  const then = new Date(isoString).getTime();
  if (isNaN(then)) return '';
  const diff = Date.now() - then;
  if (diff < 0) return 'sebentar lagi';
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'baru saja';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} mnt lalu`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} jam lalu`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} hari lalu`;
  return new Date(isoString).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}