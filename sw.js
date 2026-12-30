// ============================================================
// SERVICE WORKER — Stale-While-Revalidate
// - Instant load dari cache (cepat, offline-safe)
// - Update cache di background (auto-fresh setelah reload)
// - Skip total untuk API call ke Apps Script
// ============================================================

const CACHE_VERSION = 'v2.2.1';
const CACHE_NAME = 'tsamara-' + CACHE_VERSION;

const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/icon.svg',
  '/assets/icons.js',
  '/styles/base.css',
  '/styles/layout.css',
  '/styles/components.css',
  '/styles/dark.css',
  '/styles/pages/login.css',
  '/styles/pages/dashboard.css',
  '/js/app.js',
  '/js/core/config.js',
  '/js/core/utils.js',
  '/js/core/storage.js',
  '/js/core/events.js',
  '/js/core/state.js',
  '/js/core/api.js',
  '/js/core/queue.js',
  '/js/core/router.js',
  '/js/components/icon.js',
  '/js/components/toast.js',
  '/js/components/modal.js',
  '/js/components/confirm.js',
  '/js/components/badge.js',
  '/js/components/skeleton.js',
  '/js/components/emptyState.js',
  '/js/components/formField.js',
  '/js/modules/auth.js',
  '/js/modules/sync.js',
  '/js/modules/dashboard.js',
  '/js/modules/inventori.js',
  '/js/modules/kasir.js',
  '/js/modules/riwayat.js',
  '/js/modules/kulakan.js',
  '/js/modules/pesanan.js',
  '/js/modules/shift.js',
  '/js/modules/recap.js',
  '/styles/pages/inventori.css',
  '/styles/pages/kasir.css',
  '/styles/pages/riwayat.css',
  '/styles/pages/kulakan.css',
  '/styles/pages/pesanan.css',
  '/styles/pages/shift.css',
  '/styles/pages/recap.css'
];

// ============================================================
// INSTALL
// ============================================================

self.addEventListener('install', (event) => {
  console.info('[sw] Installing', CACHE_VERSION);
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
      .catch(err => {
        console.error('[sw] Precache gagal:', err);
      })
  );
});

// ============================================================
// ACTIVATE
// ============================================================

self.addEventListener('activate', (event) => {
  console.info('[sw] Activating', CACHE_VERSION);
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => {
          console.info('[sw] Hapus cache lama:', k);
          return caches.delete(k);
        })
      ))
      .then(() => self.clients.claim())
  );
});

// ============================================================
// FETCH — Stale-While-Revalidate
// ============================================================

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Skip non-GET (POST ke API tidak di-cache)
  if (req.method !== 'GET') return;

  // Skip cross-origin (Apps Script API calls)
  if (url.origin !== location.origin) return;

  event.respondWith(
    caches.match(req).then(cached => {
      // Fetch dari server di background — selalu, untuk update cache
      const fetchPromise = fetch(req).then(res => {
        if (res && res.ok && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
        }
        return res;
      }).catch(() => {
        // Offline: kalau tidak ada cache dan navigation, fallback ke index.html
        if (!cached && req.mode === 'navigate') {
          return caches.match('/index.html');
        }
        return null;
      });

      // Return cached instant kalau ada; kalau tidak, tunggu network
      return cached || fetchPromise || new Response('Offline — file tidak ada di cache', {
        status: 503,
        statusText: 'Service Unavailable'
      });
    })
  );
});

// ============================================================
// MESSAGE (dari halaman untuk trigger skipWaiting)
// ============================================================

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});