// POST /api/account/auth/login
// Inicia sesión de un cliente con cuenta. Devuelve cookie client_session.
// Body: { email, password }

import { query } from '@/lib/db';
import { verifyPassword, generateSessionToken, buildSessionCookie } from '@/lib/clientAuth';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  if (!checkRateLimit(ip, 'client-login', 10, 15 * 60 * 1000).allowed) {
    return Response.json({ success: false, error: 'Demasiados intentos. Probá de nuevo en unos minutos.' }, { status: 429 });
  }
  try {
    const { email, password } = await request.json();

    if (!email?.trim() || !password) {
      return Response.json({ success: false, error: 'Email y contraseña requeridos' }, { status: 400 });
    }

    const res = await query(
      `SELECT id, name, email, password_hash, email_verified, active
       FROM clients WHERE lower(email) = $1 AND password_hash IS NOT NULL`,
      [email.toLowerCase().trim()]
    );
    const client = res.rows[0];

    if (!client) {
      return Response.json({ success: false, error: 'Email o contraseña incorrectos' }, { status: 401 });
    }

    if (!client.active) {
      return Response.json({ success: false, error: 'Cuenta desactivada' }, { status: 403 });
    }

    if (!client.email_verified) {
      return Response.json({ success: false, error: 'Debes verificar tu email antes de iniciar sesión' }, { status: 403 });
    }

    const valid = await verifyPassword(password, client.password_hash);
    if (!valid) {
      return Response.json({ success: false, error: 'Email o contraseña incorrectos' }, { status: 401 });
    }

    const { token, tokenHash, expiresAt } = generateSessionToken();

    await query(
      `INSERT INTO client_sessions (client_id, token_hash, expires_at, user_agent)
       VALUES ($1, $2, $3, $4)`,
      [client.id, tokenHash, expiresAt, request.headers.get('user-agent') || null]
    );

    // Limpiar sesiones expiradas (oportunista, no bloquea el login)
    query('DELETE FROM client_sessions WHERE expires_at < NOW()').catch(() => {});

    await query('UPDATE clients SET last_login_at = now() WHERE id = $1', [client.id]);

    return new Response(
      JSON.stringify({ success: true, user: { id: client.id, name: client.name, email: client.email } }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': buildSessionCookie(token, expiresAt),
        },
      }
    );
  } catch (err) {
    console.error('Error en login:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
