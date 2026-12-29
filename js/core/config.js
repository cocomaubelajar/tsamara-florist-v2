// ============================================================
// CONFIG — Konstanta global aplikasi v2
// ============================================================

export const WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbwg0OXKih1Jq0T_Fyb9Z_5uYWqKFUdlL7zrlG008mp8PjnaMBPRlRjKnKt6vWKDsD8jyA/exec';

export const APP_VERSION = '2.0.0';
export const SCHEMA_VERSION = '2';
export const TOKEN_TTL_SECONDS = 8 * 3600;

// Set true untuk testing tanpa server (akan di-implement di 3d)
export const MOCK_MODE = false;

// Urutan flush queue — penting: transaksi dulu supaya stok benar
export const QUEUE_PRIORITY = ['transaction', 'inventory', 'kulakan', 'pesanan', 'shift', 'email', 'misc'];

// Retry policy
export const MAX_AUTO_ATTEMPTS = 5;
export const BACKOFF_SCHEDULE_MS = [1000, 3000, 9000, 27000, 60000];

// Auto-flush interval (ms)
export const AUTO_FLUSH_INTERVAL_MS = 30000;

// Storage prefix — pisahkan dari v1 (`tsamara_*`) agar bisa backup
export const STORAGE_PREFIX = 'tsamara_v2:';
export const STORAGE_V1_BACKUP_PREFIX = 'tsamara_v1_backup:';

// V1 keys yang akan dibackup saat migration
export const V1_STORAGE_KEYS = [
  'tsamara_inventory',
  'tsamara_log',
  'tsamara_kulakan',
  'tsamara_pesanan',
  'tsamara_sync_queue',
  'tsamara_tutup_kios',
  'tsamara_auth_config',
  'tsamara_auth_session',
  'tsamara_inventory_schema_version',
  'tsamara_inventory_restore_pending'
];

// Domain constants — mirror exact 11-tab v2 spreadsheet schema
export const CATEGORIES = [
  'Tanaman Hias', 'Bibit Buah / Sayur', 'Pot & Wadah',
  'Media & Pupuk', 'Aksesori', 'Paket / Jasa'
];

export const SUBCATEGORIES = [
  'Tanaman Daun', 'Tanaman Bunga', 'Tanaman Gantung', 'Tanaman Rambat',
  'Kaktus & Sukulen', 'Bromelia', 'Palem', 'Bonsai', 'Bibit Buah',
  'Sayur & Rempah', 'Pot Duduk', 'Pot Gantung', 'Planterbag', 'Polibag',
  'Lepek', 'Media Tanam', 'Pupuk', 'Turus', 'Batu Hias', 'Pakis Papan',
  'Jasa', 'Lainnya'
];

export const WADAH_VALID = [
  'Polibag', 'Pot Duduk', 'Pot Gantung', 'Tanpa Wadah', '-'
];

export const GRADES_VALID = ['Reguler', 'Obral', 'Premium', 'KW'];

export const PENEMPATAN_VALID = ['Indoor', 'Outdoor', 'Semi-Outdoor', '-'];
export const CAHAYA_VALID = ['Rendah', 'Sedang', 'Penuh', '-'];
export const SIRAM_VALID = ['Jarang', 'Sedang', 'Rutin', '-'];

export const UNITS_VALID = [
  'Polibag', 'Pot', 'Pcs', 'Ikat', 'Sak', 'Bungkus', 'Karung', 'Paket'
];

export const CATEGORY_PREFIX = {
  'Tanaman Hias': 'TNM',
  'Bibit Buah / Sayur': 'BBT',
  'Pot & Wadah': 'POT',
  'Media & Pupuk': 'MED',
  'Aksesori': 'AKS',
  'Paket / Jasa': 'PKT'
};

export const PAYMENT_METHODS = [
  'Tunai', 'QRIS', 'Transfer'
];

export const STORE_WA_NUMBER = '6285604072483';
export const DEFAULT_REPORT_EMAIL = 'tinnaqurrata77@gmail.com';