// ============================================
// app/api/auth/reset-password/route.js
// Segundo paso del flujo "Olvidé mi contraseña": valida el token que
// llegó por email y fija la nueva contraseña.
// ============================================

import { db } from '@/lib/db';
import { checkRateLimit } from '@/lib/rateLimit';
import { hashPassword, hashResetToken } from '@/lib/auth';

function getClientIp(request) {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

export async function POST(request) {
  const ip = getClientIp(request);
  const { allowed, resetInSeconds } = checkRateLimit(ip, 'reset-password', 10, 15 * 60 * 1000);
  if (!allowed) {
    return Response.json(
      { success: false, error: `Demasiados intentos. Intentá de nuevo en ${Math.ceil(resetInSeconds / 60)} minutos.` },
      { status: 429, headers: { 'Retry-After': String(resetInSeconds) } }
    );
  }

  try {
    const { token, newPassword } = await request.json();

    if (!token || typeof token !== 'string') {
      return Response.json({ success: false, error: 'Link inválido' }, { status: 400 });
    }
    if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 8) {
      return Response.json({ success: false, error: 'La nueva contraseña debe tener al menos 8 caracteres' }, { status: 400 });
    }

    const tokenHash = hashResetToken(token);
    const { data: settings } = await db.from('settings').select('id, password_reset_token, password_reset_expires').single();

    if (!settings?.password_reset_token || settings.password_reset_token !== tokenHash) {
      return Response.json({ success: false, error: 'El link es inválido o ya fue usado' }, { status: 400 });
    }
    if (!settings.password_reset_expires || new Date(settings.password_reset_expires) < new Date()) {
      return Response.json({ success: false, error: 'El link venció. Pedí uno nuevo.' }, { status: 400 });
    }

    const newHash = await hashPassword(newPassword);
    const { error } = await db.from('settings')
      .update({ admin_password_hash: newHash, password_reset_token: null, password_reset_expires: null })
      .eq('id', settings.id);
    if (error) throw error;

    return Response.json({ success: true });
  } catch (err) {
    console.error('Error en reset-password:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
