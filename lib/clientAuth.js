// ============================================================
// lib/clientAuth.js
// Autenticación de clientes con cuenta.
// Un cliente "tiene cuenta" cuando clients.password_hash no es NULL.
// Corre en Node.js runtime (no Edge) — usa bcryptjs y crypto nativo.
// ============================================================

import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { query } from '@/lib/db';

const SALT_ROUNDS = 10;
const SESSION_BYTES = 32;

// Duración de la sesión. Es una expiración *deslizante*: cada vez que el
// cliente usa el sitio (GET /api/account/auth/me) y a la sesión le quedan
// menos de SESSION_RENEW_THRESHOLD_DAYS, se extiende otros SESSION_TTL_DAYS.
// Con umbral = TTL - 1 la DB se escribe como máximo una vez por día por
// cliente. Si pasan SESSION_TTL_DAYS sin entrar, la sesión vence.
export const SESSION_TTL_DAYS = 15;
export const SESSION_RENEW_THRESHOLD_DAYS = SESSION_TTL_DAYS - 1;
export const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

// ── Contraseñas ─────────────────────────────────────────────

export async function hashPassword(plain) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain, hash) {
  if (!plain || !hash) return false;
  return bcrypt.compare(plain, hash);
}

// ── Tokens (email verify / password reset) ──────────────────

export function generateToken() {
  const token = crypto.randomBytes(SESSION_BYTES).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  return { token, tokenHash };
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ── Sesiones ────────────────────────────────────────────────
// Token opaco enviado en cookie HttpOnly; SHA-256 almacenado en DB.

export function generateSessionToken() {
  const token = crypto.randomBytes(SESSION_BYTES).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  return { token, tokenHash, expiresAt };
}

/**
 * Renueva (extiende) la sesión identificada por tokenHash si está vigente y
 * le quedan menos de SESSION_RENEW_THRESHOLD_DAYS. Es un único UPDATE
 * condicional: si no hacía falta renovar, no escribe nada y devuelve null.
 * Devuelve la nueva fecha de expiración (Date) cuando sí renovó.
 *
 * @param {string} tokenHash
 */
export async function renewSessionIfNeeded(tokenHash) {
  if (!tokenHash) return null;
  const { rows } = await query(
    `UPDATE client_sessions
        SET expires_at = now() + ($2::int * interval '1 day')
      WHERE token_hash = $1
        AND expires_at > now()
        AND expires_at < now() + ($3::int * interval '1 day')
      RETURNING expires_at`,
    [tokenHash, SESSION_TTL_DAYS, SESSION_RENEW_THRESHOLD_DAYS]
  );
  const row = rows?.[0];
  return row?.expires_at ? new Date(row.expires_at) : null;
}

export function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ── Cookie helpers ───────────────────────────────────────────

export const COOKIE_NAME = 'client_session';

export function buildSessionCookie(token, expiresAt) {
  const expires = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  return [
    `${COOKIE_NAME}=${token}`,
    `HttpOnly`,
    `Path=/`,
    `SameSite=Lax`,
    `Expires=${expires.toUTCString()}`,
    process.env.NODE_ENV === 'production' ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

export function getSessionTokenFromRequest(request) {
  const header = request.headers.get('cookie') || '';
  const match = header.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  return match ? match[1] : null;
}

/**
 * Resuelve el cliente logueado a partir de la cookie de sesión.
 * Devuelve { id, name, email, phone } o null si no hay sesión válida.
 * Nunca lanza: cualquier fallo (cookie inválida, expirada, error de DB)
 * se trata como "sin sesión".
 */
export async function resolveClientFromRequest(request) {
  const token = getSessionTokenFromRequest(request);
  if (!token) return null;
  try {
    const { rows } = await query(
      `SELECT c.id, c.name, c.email, c.phone
       FROM client_sessions cs
       JOIN clients c ON c.id = cs.client_id
       WHERE cs.token_hash = $1
         AND cs.expires_at > now()
         AND c.active = true
         AND c.password_hash IS NOT NULL`,
      [hashSessionToken(token)]
    );
    return rows[0] || null;
  } catch (err) {
    console.warn('[clientAuth] Error resolviendo sesión, se trata como invitado:', err.message);
    return null;
  }
}

/** id del cliente logueado o null. Valida la cookie contra la base (no confía en headers). */
export async function requireClientId(request) {
  const client = await resolveClientFromRequest(request);
  return client ? client.id : null;
}
