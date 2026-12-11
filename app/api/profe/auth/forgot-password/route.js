// POST { email } → manda el enlace para elegir contraseña (respuesta siempre genérica).
import { query } from '@/lib/db';
import { issueAccessToken } from '@/lib/teacherAuth';
import { sendInviteEmail } from '@/lib/emails';
import { getSettings, baseUrl } from '@/lib/settings';
import { checkRateLimit } from '@/lib/rateLimit';
import { handle, ok, fail } from '@/lib/api';

export const POST = handle(async (request) => {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  if (!checkRateLimit(ip, 'teacher-forgot', 5, 15 * 60 * 1000).allowed) return fail('Demasiados pedidos. Probá en unos minutos.', 429);
  const { email } = await request.json().catch(() => ({}));
  const { rows } = await query(
    `SELECT id, name, email FROM teachers WHERE lower(email) = $1 AND active = true AND password_hash IS NOT NULL`,
    [String(email || '').toLowerCase().trim()]
  );
  if (rows[0]) {
    const token = await issueAccessToken(rows[0].id, 2);
    await sendInviteEmail(await getSettings(), { to: rows[0].email, name: rows[0].name.split(' ')[0], url: `${baseUrl()}/profe/clave?token=${token}`, kind: 'teacher' });
  }
  return ok({ message: 'Si el email tiene acceso, recibirás un enlace.' });
});
