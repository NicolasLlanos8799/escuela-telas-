// POST /api/account/auth/forgot-password
// Envía email de recuperación de contraseña a un cliente con cuenta.
// Body: { email }

import { query } from '@/lib/db';
import { generateToken } from '@/lib/clientAuth';
import { sendMail, renderEmail } from '@/lib/mail';
import { getSettings, baseUrl } from '@/lib/settings';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  if (!checkRateLimit(ip, 'client-forgot', 5, 15 * 60 * 1000).allowed) {
    return Response.json({ success: false, error: 'Demasiados pedidos. Probá en unos minutos.' }, { status: 429 });
  }
  try {
    const { email } = await request.json();

    if (!email?.trim()) {
      return Response.json({ success: false, error: 'Email requerido' }, { status: 400 });
    }

    const res = await query(
      `SELECT id, name FROM clients
       WHERE lower(email) = $1 AND active = true AND password_hash IS NOT NULL`,
      [email.toLowerCase().trim()]
    );

    // Respuesta genérica siempre para no revelar si el email existe
    if (res.rows.length === 0) {
      return Response.json({ success: true, message: 'Si el email existe, recibirás un enlace de recuperación.' });
    }

    const client = res.rows[0];
    const { token, tokenHash } = generateToken();
    const expires = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2h

    await query(
      'UPDATE clients SET reset_token = $1, reset_expires = $2, updated_at = now() WHERE id = $3',
      [tokenHash, expires, client.id]
    );

    const settings = await getSettings();
    await sendMail({
      to: email.toLowerCase().trim(),
      subject: `Recuperar contraseña — ${settings.business_name}`,
      businessName: settings.business_name,
      html: renderEmail({
        businessName: settings.business_name,
        title: 'Recuperar contraseña',
        paragraphs: [`Hola ${client.name}, recibimos una solicitud para restablecer tu contraseña.`, 'El enlace vence en 2 horas. Si no lo pediste vos, ignorá este mensaje.'],
        button: { href: `${baseUrl()}/account/reset?token=${token}`, label: 'Elegir una nueva contraseña' },
      }),
    });

    return Response.json({ success: true, message: 'Si el email existe, recibirás un enlace de recuperación.' });
  } catch (err) {
    console.error('Error en forgot-password:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
