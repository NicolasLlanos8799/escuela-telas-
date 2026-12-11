// POST { action: 'invite' | 'revoke' }
//   invite → genera el enlace para que la profe elija su contraseña (7 días) y se lo
//            manda por email. Si no hay email configurado, devuelve el enlace para
//            que la escuela se lo pase por WhatsApp.
//   revoke → quita el acceso y cierra sus sesiones.
import { query } from '@/lib/db';
import { issueAccessToken } from '@/lib/teacherAuth';
import { sendInviteEmail } from '@/lib/emails';
import { getSettings, baseUrl } from '@/lib/settings';
import { withAdmin, ok, fail, idParam } from '@/lib/api';

export const POST = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const { action } = await request.json().catch(() => ({}));
  const { rows } = await query('SELECT id, name, email, active FROM teachers WHERE id = $1', [id]);
  const t = rows[0];
  if (!t) return fail('No encontrada.', 404);

  if (action === 'revoke') {
    await query('UPDATE teachers SET password_hash = NULL, reset_token = NULL, reset_expires = NULL WHERE id = $1', [id]);
    await query('DELETE FROM teacher_sessions WHERE teacher_id = $1', [id]);
    return ok();
  }
  if (action === 'invite') {
    if (!t.active) return fail('La profe está inactiva.', 409);
    if (!t.email) return fail('Cargale primero un email a la profe: es con lo que va a ingresar.', 409);
    const token = await issueAccessToken(id, 24 * 7);
    const url = `${baseUrl()}/profe/clave?token=${token}`;
    const mail = await sendInviteEmail(await getSettings(), { to: t.email, name: t.name.split(' ')[0], url, kind: 'teacher' });
    return ok({ link: url, emailSent: Boolean(mail?.ok) });
  }
  return fail('Acción inválida.');
});
