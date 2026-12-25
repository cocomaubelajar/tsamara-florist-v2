// ============================================================
// EVENTS — Pub/sub sederhana
// ============================================================

const listeners = new Map();

/** Subscribe ke event, return unsubscribe function */
export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => off(event, fn);
}

/** Unsubscribe */
export function off(event, fn) {
  const set = listeners.get(event);
  if (set) set.delete(fn);
}

/** Subscribe sekali, auto-unsubscribe setelah trigger */
export function once(event, fn) {
  const unsub = on(event, (...args) => {
    unsub();
    fn(...args);
  });
  return unsub;
}

/** Emit event — sinkron, setiap handler dibungkus try/catch */
export function emit(event, payload) {
  const set = listeners.get(event);
  if (!set || set.size === 0) return;
  set.forEach(fn => {
    try {
      fn(payload);
    } catch (e) {
      console.error(`[events] handler "${event}" error:`, e);
    }
  });
}

/** Debug: list semua event yang terdaftar */
export function listListeners() {
  const out = {};
  listeners.forEach((set, event) => {
    out[event] = set.size;
  });
  return out;
}

/** Hapus semua listener (hati-hati — biasanya hanya untuk testing) */
export function clearAll() {
  listeners.clear();
}