// POST { email, password } → inicia sesión de profe.
import { query } from '@/lib/db';
import { verifyPassword, newSession, buildCookie } from '@/lib/teacherAuth';
import { checkRateLimit } from '@/lib/rateLimit';
import { handle, ok, fail } from '@/lib/api';

// Hash de relleno para que tardar lo mismo exista o no la profe (no revela emails).
const DUMMY = '$2a$10$7EqJtq98hPqEX7fNZaFWoOa3bQp8o3b0y0wq0m1M7oY6mO3m6y8uK';

export const POST = handle(async (request) => {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  if (!checkRateLimit(ip, 'teacher-login', 10, 15 * 60 * 1000).allowed) return fail('Demasiados intentos. Probá en unos minutos.', 429);
  const { email, password } = await request.json().catch(() => ({}));
  const { rows } = await query(
    `SELECT id, name, email, password_hash FROM teachers WHERE lower(email) = $1 AND active = true AND password_hash IS NOT NULL`,
    [String(email || '').toLowerCase().trim()]
  );
  const t = rows[0];
  const good = await verifyPassword(String(password || ''), t?.password_hash || DUMMY);
  if (!t || !good) return fail('Email o contraseña incorrectos.', 401);

  const { token, tokenHash, expiresAt } = newSession();
  await query('INSERT INTO teacher_sessions (teacher_id, token_hash, expires_at) VALUES ($1, $2, $3)', [t.id, tokenHash, expiresAt]);
  await query('UPDATE teachers SET last_login_at = now() WHERE id = $1', [t.id]);
  await query('DELETE FROM teacher_sessions WHERE teacher_id = $1 AND expires_at < now()', [t.id]);
  const res = ok({ teacher: { id: t.id, name: t.name } });
  res.headers.append('Set-Cookie', buildCookie(token, expiresAt));
  return res;
});
