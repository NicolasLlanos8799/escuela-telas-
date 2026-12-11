// ============================================
// app/api/admin/auth/change-password/route.js
// Cambiar la contraseña del panel /admin desde /admin/configuracion.
// Protegido por middleware.js (cookie admin_session).
//
// Pide la contraseña actual igual, como segunda confirmación (no solo
// la cookie de sesión) — evita que alguien con la sesión abierta en un
// dispositivo ajeno cambie la contraseña sin saber la actual. La llave
// maestra también sirve como "actual" acá, por si el dueño la usó para
// entrar y quiere fijar una nueva contraseña normal.
// ============================================

import { db } from '@/lib/db';
import { hashPassword, verifyPassword, isMasterPassword } from '@/lib/auth';

export async function POST(request) {
  try {
    const { currentPassword, newPassword } = await request.json();

    if (!currentPassword || typeof currentPassword !== 'string') {
      return Response.json({ success: false, error: 'Falta la contraseña actual' }, { status: 400 });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return Response.json({ success: false, error: 'La nueva contraseña debe tener al menos 8 caracteres' }, { status: 400 });
    }

    const { data: settings } = await db.from('settings').select('id, admin_password_hash').single();
    if (!settings) {
      return Response.json({ success: false, error: 'No se encontró la configuración del negocio' }, { status: 500 });
    }

    let currentValid = isMasterPassword(currentPassword);
    if (!currentValid && settings.admin_password_hash) {
      currentValid = await verifyPassword(currentPassword, settings.admin_password_hash);
    } else if (!currentValid && !settings.admin_password_hash) {
      // Todavía no hay hash en DB (no se hizo login normal desde la migración) — comparar contra env var vieja.
      currentValid = currentPassword === process.env.ADMIN_PASSWORD;
    }

    if (!currentValid) {
      return Response.json({ success: false, error: 'La contraseña actual no es correcta' }, { status: 401 });
    }

    const newHash = await hashPassword(newPassword);
    const { error } = await db.from('settings')
      .update({ admin_password_hash: newHash, password_reset_token: null, password_reset_expires: null })
      .eq('id', settings.id);
    if (error) throw error;

    return Response.json({ success: true });
  } catch (err) {
    console.error('Error cambiando contraseña:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
