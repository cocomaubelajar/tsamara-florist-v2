// ============================================================
// ROUTER — Hash-based router (jalan di Netlify tanpa config)
// Format: #/kasir, #/inventori/edit/123
// ============================================================

import { emit } from './events.js';

const routes = [];
let currentRoute = null;
let isStarted = false;

/**
 * Register route pattern → handler.
 * @param {string} pattern - mis. "/dashboard", "/kasir", "/inventori/edit/:id"
 * @param {(params: object) => void} handler
 */
export function register(pattern, handler) {
  routes.push({ pattern, handler });
}

/**
 * Navigate ke path — update hash, handler akan jalan otomatis.
 * @param {string} path - mis. "/kasir"
 * @param {boolean} replace - ganti history (tidak push)
 */
export function navigate(path, { replace = false } = {}) {
  const hash = path.startsWith('#') ? path : '#' + path;
  if (replace) {
    window.location.replace(hash);
  } else {
    window.location.hash = hash;
  }
}

/** Ambil current path (tanpa `#`) */
export function getCurrentPath() {
  const hash = window.location.hash.slice(1);
  return hash || '/dashboard';
}

/** Parse path menjadi segmen array: "/inventori/edit/123" → ["inventori","edit","123"] */
function splitPath(path) {
  return path.split('/').filter(Boolean);
}

/**
 * Match pattern dengan path actual.
 * @returns {object|null} params kalau match, null kalau tidak
 */
function matchRoute(pattern, path) {
  const pSeg = splitPath(pattern);
  const aSeg = splitPath(path);

  if (pSeg.length !== aSeg.length) return null;

  const params = {};
  for (let i = 0; i < pSeg.length; i++) {
    const p = pSeg[i];
    const a = aSeg[i];
    if (p.startsWith(':')) {
      params[p.slice(1)] = decodeURIComponent(a);
    } else if (p !== a) {
      return null;
    }
  }
  return params;
}

function handleRoute() {
  const path = getCurrentPath();

  for (const route of routes) {
    const params = matchRoute(route.pattern, path);
    if (params !== null) {
      currentRoute = { path, pattern: route.pattern, params };
      emit('router:change', currentRoute);
      try {
        route.handler(params);
      } catch (e) {
        console.error('[router] handler error:', route.pattern, e);
        emit('router:error', { path, error: e });
      }
      return;
    }
  }

  // 404 — tidak ada pattern match
  console.warn('[router] route tidak ditemukan:', path);
  emit('router:not-found', { path });
}

/**
 * Start router — listen hashchange + handle initial route.
 * Dipanggil sekali di app.js boot.
 */
export function start() {
  if (isStarted) return;
  isStarted = true;
  window.addEventListener('hashchange', handleRoute);
  handleRoute();
  console.info('[router] started');
}

export function stop() {
  if (!isStarted) return;
  window.removeEventListener('hashchange', handleRoute);
  isStarted = false;
}

/** Get current route info */
export function getCurrent() {
  return currentRoute;
}

/** List semua pattern yang terdaftar (debug) */
export function listRoutes() {
  return routes.map(r => r.pattern);
}