// ============================================
// lib/rateLimit.js
// Rate limiter en memoria con sliding window.
// Funciona en Node.js runtime (no Edge).
// ============================================

const store = new Map(); // ip:action → [timestamps]

/**
 * Verifica si el IP supera el límite.
 * @param {string} ip
 * @param {string} action   - clave para separar límites por endpoint
 * @param {number} limit    - max requests permitidas en la ventana
 * @param {number} windowMs - ventana de tiempo en ms
 * @returns {{ allowed: boolean, remaining: number, resetInSeconds: number }}
 */
export function checkRateLimit(ip, action, limit, windowMs) {
  const key = `${ip}:${action}`;
  const now = Date.now();
  const windowStart = now - windowMs;

  // Obtener timestamps anteriores, filtrar los que ya expiraron
  const timestamps = (store.get(key) || []).filter(t => t > windowStart);

  const remaining = Math.max(0, limit - timestamps.length);
  const allowed = timestamps.length < limit;

  if (allowed) {
    timestamps.push(now);
    store.set(key, timestamps);
  }

  const oldest = timestamps[0] ?? now;
  const resetInSeconds = Math.ceil((oldest + windowMs - now) / 1000);

  return { allowed, remaining: allowed ? remaining - 1 : 0, resetInSeconds };
}

/**
 * Limpia entradas expiradas del store (llamar periódicamente si se desea).
 */
export function pruneStore(windowMs = 60 * 60 * 1000) {
  const cutoff = Date.now() - windowMs;
  for (const [key, timestamps] of store.entries()) {
    const filtered = timestamps.filter(t => t > cutoff);
    if (filtered.length === 0) store.delete(key);
    else store.set(key, filtered);
  }
}
