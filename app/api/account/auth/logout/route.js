// POST /api/account/auth/logout
// Cierra la sesión: elimina la sesión de DB y borra la cookie.

import { query } from '@/lib/db';
import { hashSessionToken, clearSessionCookie, getSessionTokenFromRequest } from '@/lib/clientAuth';

export async function POST(request) {
  try {
    const token = getSessionTokenFromRequest(request);
    if (token) {
      await query('DELETE FROM client_sessions WHERE token_hash = $1', [hashSessionToken(token)]);
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': clearSessionCookie(),
      },
    });
  } catch (err) {
    console.error('Error en logout:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
