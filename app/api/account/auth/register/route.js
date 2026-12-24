// POST /api/account/auth/register
// Activa una cuenta sobre un cliente. Si el email ya existe como cliente sin
// cuenta (cargado por el profesor o invitado que reservó antes), se activa la
// cuenta sobre ESE cliente y hereda su historial y su pack. Si no existe, se
// crea el cliente. Envía email de verificación.
// Body: { name, email, phone?, password, next? }

import { query } from '@/lib/db';
import { hashPassword, generateToken } from '@/lib/clientAuth';
import { sendMail, renderEmail, isEmailConfigured } from '@/lib/mail';
import { getSettings, baseUrl } from '@/lib/settings';
import { checkRateLimit } from '@/lib/rateLimit';
import { safeNext } from '@/lib/safeNext';

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  if (!checkRateLimit(ip, 'register', 8, 60 * 60 * 1000).allowed) {
    return Response.json({ success: false, error: 'Demasiados intentos. Probá más tarde.' }, { status: 429 });
  }
  try {
    const { name, email, phone, password, next } = await request.json();

    if (!name?.trim() || !email?.trim() || !password) {
      return Response.json({ success: false, error: 'Nombre, email y contraseña son requeridos' }, { status: 400 });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ success: false, error: 'Email inválido' }, { status: 400 });
    }

    if (password.length < 8) {
      return Response.json({ success: false, error: 'La contraseña debe tener al menos 8 caracteres' }, { status: 400 });
    }

    const safeEmail = email.toLowerCase().trim();
    const safeName = name.trim();
    const safePhone = phone?.trim() || null;

    const existing = await query(
      'SELECT id, password_hash FROM clients WHERE lower(email) = $1',
      [safeEmail]
    );
    const client = existing.rows[0];

    if (client?.password_hash) {
      return Response.json({ success: false, error: 'Ya existe una cuenta con ese email' }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);
    const { token: verifyToken, tokenHash: verifyTokenHash } = generateToken();
    const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    if (client) {
      // Cliente conocido sin cuenta → activar cuenta sobre el mismo registro.
      await query(
        `UPDATE clients
         SET name = $2, phone = COALESCE($3, phone),
             password_hash = $4, email_verified = false,
             verify_token = $5, verify_expires = $6,
             active = true, updated_at = now()
         WHERE id = $1`,
        [client.id, safeName, safePhone, passwordHash, verifyTokenHash, verifyExpires]
      );
    } else {
      await query(
        `INSERT INTO clients (name, email, phone, password_hash, verify_token, verify_expires)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [safeName, safeEmail, safePhone, passwordHash, verifyTokenHash, verifyExpires]
      );
    }

    const settings = await getSettings();
    // El enlace recuerda qué estaba eligiendo, para volver ahí después de ingresar.
    const dest = safeNext(next);
    const verifyUrl = `${baseUrl()}/account/verificar-email?token=${verifyToken}${dest ? `&next=${encodeURIComponent(dest)}` : ''}`;
    const mail = await sendMail({
      to: safeEmail,
      subject: `Verificá tu cuenta — ${settings.business_name}`,
      businessName: settings.business_name,
      html: renderEmail({
        businessName: settings.business_name,
        title: 'Verificá tu cuenta',
        paragraphs: [`Hola ${safeName}, gracias por registrarte. Confirmá tu email para poder inscribir a tu alumna y pagar las cuotas.`, 'El enlace vence en 24 horas.'],
        button: { href: verifyUrl, label: 'Verificar mi cuenta' },
      }),
    });

    // Sólo en desarrollo, sin Resend configurado: se verifica sola para poder probar el flujo.
    if (!isEmailConfigured() && process.env.NODE_ENV !== 'production') {
      await query('UPDATE clients SET email_verified = true, verify_token = NULL WHERE lower(email) = $1', [safeEmail]);
      return Response.json({ success: true, message: 'Cuenta creada y verificada (modo desarrollo: sin email configurado).' }, { status: 201 });
    }
    if (!mail.ok) console.error('[register] no se pudo enviar el email de verificación:', mail.error);

    return Response.json({ success: true, message: 'Cuenta creada. Revisa tu email para verificarla.' }, { status: 201 });
  } catch (err) {
    console.error('Error en register:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
