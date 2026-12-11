// POST { token, password } → la profe elige su contraseña (alta o recuperación).
import { query } from '@/lib/db';
import { hashToken, hashPassword } from '@/lib/teacherAuth';
import { handle, ok, fail } from '@/lib/api';

export const POST = handle(async (request) => {
  const { token, password } = await request.json().catch(() => ({}));
  if (!token || !password) return fail('Faltan datos.');
  if (String(password).length < 8) return fail('La contraseña debe tener al menos 8 caracteres.');
  const { rows } = await query(
    `SELECT id FROM teachers WHERE reset_token = $1 AND reset_expires > now() AND active = true`,
    [hashToken(String(token))]
  );
  if (!rows[0]) return fail('El enlace no es válido o ya venció. Pedí uno nuevo.', 400);
  const id = rows[0].id;
  await query('UPDATE teachers SET password_hash = $1, reset_token = NULL, reset_expires = NULL WHERE id = $2', [await hashPassword(String(password)), id]);
  await query('DELETE FROM teacher_sessions WHERE teacher_id = $1', [id]); // cierra sesiones anteriores
  return ok();
});
