// ============================================================
// APP — Entry point: boot sequence, routing, nav wiring
// ============================================================

import {
  APP_VERSION,
  MOCK_MODE
} from './core/config.js';

import * as storage from './core/storage.js';
import * as state from './core/state.js';
import * as router from './core/router.js';
import * as queue from './core/queue.js';
import * as api from './core/api.js';
import { on, emit } from './core/events.js';

import { injectSprite, hydrateIconSlots, renderIcon } from '../assets/icons.js';
import { toastError, toastSuccess, toastInfo } from './components/toast.js';
import { openModal, closeModal } from './components/modal.js';

import * as auth from './modules/auth.js';
import * as sync from './modules/sync.js';
import * as dashboard from './modules/dashboard.js';
import * as inventori from './modules/inventori.js';
import * as riwayat from './modules/riwayat.js';
import * as kasir from './modules/kasir.js';
import * as kulakan from './modules/kulakan.js';
import * as pesanan from './modules/pesanan.js';
import * as shift from './modules/shift.js';
import * as recap from './modules/recap.js';

// ============================================================
// BOOT
// ============================================================

document.addEventListener('DOMContentLoaded', boot);

async function boot() {
  console.log(`[app] Tsamara Florist v${APP_VERSION}${MOCK_MODE ? ' (MOCK MODE)' : ''}`);

  try {
    // 1. Inject icon sprite
    injectSprite();

    // 2. Hydrate state from localStorage
    state.hydrate();

    // 3. Migrate v1 data (backup + wipe)
    if (storage.hasV1Data()) {
      const migrated = storage.migrateFromV1();
      if (migrated.length > 0) {
        console.info(`[app] ${migrated.length} key v1 dimigrasi ke backup`);
      }
    }

    // 4. Apply theme
    applyTheme();

    // 5. Init modules
    auth.init();
    sync.init();
    dashboard.init();
    inventori.init();
    kasir.init();
    riwayat.init();
    kulakan.init();
    pesanan.init();
    shift.init();
    recap.init();

    // 6. Register routes
    registerRoutes();

    // 7. Wire UI
    wireNavigation();
    wireMoreMenu();
    wireDarkMode();
    wireAuthFlow();
    wireQueueAuthFail();

    // 8. Auth check → tampilkan login atau app
    if (state.isAuthenticated()) {
      auth.showAppShell();
      router.start();
      // Verify session (silent)
      verifyAndSync();
    } else {
      auth.showLoginScreen();
      // Router belum start — akan start setelah login
    }

    // 9. Start auto-flush queue
    queue.startAutoFlush();

    // 10. Hydrate icons in initial DOM
    hydrateIconSlots();

    // 11. Observe DOM mutations → auto-hydrate new icons
    observeIconMutations();

    // 12. Register PWA
    registerServiceWorker();

    console.info('[app] Boot selesai');
  } catch (e) {
    console.error('[app] Boot gagal:', e);
    toastError('Aplikasi gagal dimuat. Coba refresh halaman.');
  }
}

// ============================================================
// VERIFY & SYNC
// ============================================================

async function verifyAndSync() {
  try {
    const verify = await api.auth.verify();
    if (!verify.valid) {
      state.clear('session');
      emit('auth:logout');
      return;
    }
    sync.doSync();
  } catch (e) {
    if (e.code === 'AUTH_INVALID' || e.code === 'AUTH_MISSING') {
      state.clear('session');
      emit('auth:logout');
      return;
    }
    // Network error — offline mode, tetap tampilkan data cache
    console.warn('[app] verify gagal (offline?):', e.message || e);
    if (navigator.onLine) {
      toastInfo('Tidak dapat memverifikasi sesi — bekerja offline');
    }
  }
}

// ============================================================
// ROUTES
// ============================================================

function registerRoutes() {
  router.register('/', () => router.navigate('/dashboard', { replace: true }));
  router.register('/dashboard', () => showPage('dashboard'));
  router.register('/kasir', () => showPage('kasir'));
  router.register('/kulakan', () => showPage('kulakan'));
  router.register('/pesanan', () => showPage('pesanan'));
  router.register('/inventori', () => showPage('inventori'));
  router.register('/riwayat', () => showPage('riwayat'));
  router.register('/shift', () => showPage('shift'));
  router.register('/recap', () => showPage('recap'));
}

function showPage(pageName) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('page-' + pageName);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-btn[data-page]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === pageName);
  });

  emit('page:show', { page: pageName });

  if (window.innerWidth >= 840) {
    updateNavIndicator(pageName);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ============================================================
// NAVIGATION
// ============================================================

function wireNavigation() {
  document.querySelectorAll('.nav-btn[data-page]').forEach(btn => {
    btn.addEventListener('click', () => {
      const page = btn.dataset.page;
      router.navigate('/' + page);
    });
  });

  window.addEventListener('resize', () => {
    const current = router.getCurrent();
    if (current) {
      updateNavIndicator(current.path.replace(/^\//, ''));
    }
  });
}

function updateNavIndicator(pageName) {
  if (window.innerWidth < 840) return;
  const activeBtn = document.querySelector(`.nav-btn[data-page="${pageName}"]`);
  const indicator = document.getElementById('navIndicator');
  if (!indicator) return;

  if (!activeBtn) {
    indicator.style.opacity = '0';
    return;
  }

  indicator.style.opacity = '1';
  const navRect = document.getElementById('appNav').getBoundingClientRect();
  const btnRect = activeBtn.getBoundingClientRect();

  indicator.style.top = (btnRect.top - navRect.top) + 'px';
  indicator.style.height = btnRect.height + 'px';
}

// ============================================================
// MORE MENU (mobile: akses Shift, Theme, Account, Logout)
// ============================================================

function wireMoreMenu() {
  document.getElementById('moreMenuBtn')?.addEventListener('click', openMoreMenu);
  on('queue:changed', updateMoreBadge);
  on('state:pesanan', updateMoreBadge);
  on('sync:completed', updateMoreBadge);
  updateMoreBadge();
}

function updateMoreBadge() {
  const dot = document.getElementById('moreMenuBadgeDot');
  if (!dot) return;
  const pendingQueue = queue.getPendingCount() + queue.getFailedCount();
  const pesanan = state.get('pesanan') || [];
  const endToday = new Date();
  endToday.setHours(23, 59, 59, 999);
  const dueOrders = pesanan.filter(p => {
    if (String(p.status).toLowerCase() === 'sudah') return false;
    if (!p.tanggal) return false;
    const d = /^\d{4}-\d{2}-\d{2}$/.test(p.tanggal) ? new Date(p.tanggal + 'T12:00:00') : new Date(p.tanggal);
    return !isNaN(d.getTime()) && d <= endToday;
  }).length;
  dot.hidden = (pendingQueue + dueOrders) === 0;
}

function openMoreMenu() {
  const theme = state.get('theme') || 'light';
  const session = state.get('session');
  const isAdmin = state.isAdmin();

  const content = `
    <div style="display:flex; flex-direction:column; gap:8px;">
      <button type="button" class="btn btn-outline btn-full" data-more="riwayat">
        <span class="icon-slot">${renderIcon('history', { size: 18 })}</span>
        <span>Transaksi</span>
      </button>
      <button type="button" class="btn btn-outline btn-full" data-more="shift">
        <span class="icon-slot">${renderIcon('store', { size: 18 })}</span>
        <span>Tutup Kios &amp; Kas Laci</span>
      </button>
      <button type="button" class="btn btn-outline btn-full" data-more="pesanan">
        <span class="icon-slot">${renderIcon('clipboard-list', { size: 18 })}</span>
        <span>Pesanan Customer</span>
      </button>
      <button type="button" class="btn btn-outline btn-full" data-more="kulakan">
        <span class="icon-slot">${renderIcon('list', { size: 18 })}</span>
        <span>Kulakan</span>
      </button>
      <button type="button" class="btn btn-secondary btn-full" data-more="recap">
        <span class="icon-slot">${renderIcon('calendar', { size: 18 })}</span>
        <span>Recap Bulanan</span>
      </button>
      <button type="button" class="btn btn-outline btn-full" data-more="theme">
        <span class="icon-slot">${renderIcon(theme === 'dark' ? 'sun' : 'moon', { size: 18 })}</span>
        <span>Tema ${theme === 'dark' ? 'Terang' : 'Gelap'}</span>
      </button>
      ${isAdmin ? `
        <button type="button" class="btn btn-outline btn-full" data-more="account">
          <span class="icon-slot">${renderIcon('user-shield', { size: 18 })}</span>
          <span>Akun &amp; Pengaturan</span>
        </button>
      ` : ''}
      <button type="button" class="btn btn-danger btn-full" data-more="logout">
        <span class="icon-slot">${renderIcon('log-out', { size: 18 })}</span>
        <span>Keluar</span>
      </button>
    </div>
    ${session ? `<p style="margin-top:12px; font-size:0.75rem; color:var(--text-muted); text-align:center;">
      Login sebagai: <strong>${session.user?.name || '-'}</strong>
    </p>` : ''}
  `;

  const modal = openModal({
    title: 'Menu Lainnya',
    content,
    dismissible: true,
    actions: []
  });
  if (!modal) return;

  modal.querySelector('[data-more="riwayat"]')?.addEventListener('click', () => { closeModal(); router.navigate('/riwayat'); });
  modal.querySelector('[data-more="shift"]')?.addEventListener('click', () => { closeModal(); router.navigate('/shift'); });
  modal.querySelector('[data-more="pesanan"]')?.addEventListener('click', () => { closeModal(); router.navigate('/pesanan'); });
  modal.querySelector('[data-more="kulakan"]')?.addEventListener('click', () => { closeModal(); router.navigate('/kulakan'); });
  modal.querySelector('[data-more="recap"]')?.addEventListener('click', () => { closeModal(); router.navigate('/recap'); });
  modal.querySelector('[data-more="theme"]')?.addEventListener('click', () => { closeModal(); toggleTheme(); });
  modal.querySelector('[data-more="account"]')?.addEventListener('click', () => { closeModal(); auth.openAccountModal(); });
  modal.querySelector('[data-more="logout"]')?.addEventListener('click', () => { closeModal(); auth.logout(); });
}

// ============================================================
// DARK MODE
// ============================================================

function wireDarkMode() {
  document.getElementById('darkModeToggle')?.addEventListener('click', toggleTheme);
}

function applyTheme() {
  const theme = state.get('theme') || 'light';
  document.body.classList.toggle('dark', theme === 'dark');
  const iconSlot = document.getElementById('darkModeIconSlot');
  if (iconSlot) {
    iconSlot.innerHTML = renderIcon(theme === 'dark' ? 'sun' : 'moon', { size: 20 });
    iconSlot.dataset.iconHydrated = '1';
  }
}

function toggleTheme() {
  const current = state.get('theme') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  state.set('theme', next);
  applyTheme();
}

// ============================================================
// AUTH FLOW
// ============================================================

function wireAuthFlow() {
  on('auth:login-success', () => {
    auth.showAppShell();
    router.start();
    sync.doSync();
  });

  on('auth:logout', () => {
    auth.showLoginScreen();
  });
}

function wireQueueAuthFail() {
  // Ketika queue auto-flush kena AUTH error di background
  on('queue:end', ({ needsAuth }) => {
    if (needsAuth && state.isAuthenticated()) {
      toastError('Sesi berakhir. Silakan login ulang.');
      state.clear('session');
      emit('auth:logout');
    }
  });
}

// ============================================================
// ICON MUTATION OBSERVER
// ============================================================

function observeIconMutations() {
  if (!window.MutationObserver) return;

  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      hydrateIconSlots();
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

// ============================================================
// SERVICE WORKER
// ============================================================

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const isLocalhost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !isLocalhost) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then(reg => console.info('[sw] Terdaftar:', reg.scope))
      .catch(err => console.warn('[sw] Gagal daftar:', err));
  });
}

// ============================================================
// GLOBAL EXPORT — untuk debugging dari console
// ============================================================

window.__app = {
  version: APP_VERSION,
  state,
  router,
  queue,
  api,
  auth,
  sync,
  dashboard,
  events: { on, emit }
};