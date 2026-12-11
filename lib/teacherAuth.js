// ============================================
// lib/teacherAuth.js — acceso de las profes (sólo lectura de lo suyo).
// Mismo esquema que las familias: cookie opaca + SHA-256 en `teacher_sessions`.
// Una profe "tiene acceso" cuando teachers.password_hash no es NULL.
// ============================================
import crypto from 'crypto';
import { query } from '@/lib/db';
import { hashPassword, verifyPassword, hashToken, generateToken } from '@/lib/clientAuth';

export { hashPassword, verifyPassword, hashToken, generateToken };

export const TEACHER_COOKIE = 'teacher_session';
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export function newSession() {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + SESSION_TTL_MS) };
}

export const buildCookie = (token, expiresAt) =>
  [`${TEACHER_COOKIE}=${token}`, 'HttpOnly', 'Path=/', 'SameSite=Lax', `Expires=${expiresAt.toUTCString()}`, process.env.NODE_ENV === 'production' ? 'Secure' : '']
    .filter(Boolean).join('; ');

export const clearCookie = () => `${TEACHER_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;

export function tokenFromRequest(request) {
  const m = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${TEACHER_COOKIE}=([^;]+)`));
  return m ? m[1] : null;
}

/** La profe logueada ({ id, name, email }) o null. Valida la cookie contra la base. Nunca lanza. */
export async function resolveTeacherFromRequest(request) {
  const token = tokenFromRequest(request);
  if (!token) return null;
  try {
    const { rows } = await query(
      `SELECT t.id, t.name, t.email FROM teacher_sessions ts JOIN teachers t ON t.id = ts.teacher_id
        WHERE ts.token_hash = $1 AND ts.expires_at > now() AND t.active = true AND t.password_hash IS NOT NULL`,
      [hashToken(token)]
    );
    return rows[0] || null;
  } catch (err) {
    console.warn('[teacherAuth] error resolviendo sesión:', err.message);
    return null;
  }
}

/** Genera y guarda un token de acceso/recuperación (se manda crudo, se guarda el hash). */
export async function issueAccessToken(teacherId, hours) {
  const { token, tokenHash } = generateToken();
  await query('UPDATE teachers SET reset_token = $1, reset_expires = now() + ($3::int * interval \'1 hour\') WHERE id = $2', [tokenHash, teacherId, hours]);
  return token;
}
