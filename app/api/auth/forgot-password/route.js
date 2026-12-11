// ============================================
// app/api/auth/forgot-password/route.js
// "Olvidé mi contraseña" del panel /admin — un solo dueño, así que no
// se pide email: se genera un token y se manda SIEMPRE al email ya
// configurado en settings.notify_owner_email (no hay a quién más
// mandárselo, y así no hay forma de que alguien lo redirija a otro lado).
//
// Rate limit generoso pero real: 3 pedidos por IP cada 15 minutos.
// ============================================

import { db } from '@/lib/db';
import { checkRateLimit } from '@/lib/rateLimit';
import { generateResetToken } from '@/lib/auth';
import { sendMail, renderEmail, isEmailConfigured } from '@/lib/mail';
import { baseUrl as siteUrl } from '@/lib/settings';

function getClientIp(request) {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

export async function POST(request) {
  const ip = getClientIp(request);
  const { allowed, resetInSeconds } = checkRateLimit(ip, 'forgot-password', 3, 15 * 60 * 1000);
  if (!allowed) {
    return Response.json(
      { success: false, error: `Demasiados pedidos. Intentá de nuevo en ${Math.ceil(resetInSeconds / 60)} minutos.` },
      { status: 429, headers: { 'Retry-After': String(resetInSeconds) } }
    );
  }

  // Respuesta genérica siempre — no le decimos a quien pide si hay o no
  // email configurado, para no filtrar info del negocio.
  const genericOk = Response.json({
    success: true,
    message: 'Si hay un correo de recuperación configurado, recibirás un enlace en unos minutos.',
  });

  try {
    const { data: settings } = await db.from('settings').select('*').single();
    if (!settings?.notify_owner_email) {
      console.log('[ForgotPassword] Sin notify_owner_email configurado — no se manda nada');
      return genericOk;
    }

    if (!isEmailConfigured()) {
      console.log('[ForgotPassword] Credenciales de email no configuradas — no se manda nada');
      return genericOk;
    }

    const { token, tokenHash } = generateResetToken();
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

    const { error } = await db.from('settings')
      .update({ password_reset_token: tokenHash, password_reset_expires: expires.toISOString() })
      .eq('id', settings.id);
    if (error) throw error;

    const resetUrl = `${siteUrl()}/admin/login/reset?token=${token}`;
    await sendMail({
      to: settings.notify_owner_email,
      subject: `Recuperar contraseña — ${settings.business_name}`,
      businessName: settings.business_name,
      html: renderEmail({
        businessName: settings.business_name,
        title: 'Recuperar contraseña del panel',
        paragraphs: ['Pediste restablecer la contraseña del panel de administración. El enlace vence en 1 hora.'],
        button: { href: resetUrl, label: 'Elegir una nueva contraseña' },
      }),
    });

    return genericOk;
  } catch (err) {
    console.error('Error en forgot-password:', err);
    // No delatamos el error interno — misma respuesta genérica.
    return genericOk;
  }
}
