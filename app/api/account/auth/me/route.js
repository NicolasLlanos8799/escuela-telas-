// GET /api/account/auth/me
// Devuelve los datos del cliente autenticado.
// Middleware ya validó la sesión e inyectó x-client-id en los headers.
//
// Expiración deslizante: si a la sesión le quedan menos de
// SESSION_RENEW_THRESHOLD_DAYS (14) se extiende a now() + SESSION_TTL_DAYS (15)
// y se reenvía la cookie con el nuevo Expires. Como el umbral es TTL - 1 día,
// la DB se escribe como máximo una vez por día por cliente, no en cada request.
// Cualquier página que consulte este endpoint (portada, /reservar, /account)
// cuenta como "uso" y mantiene viva la sesión.

import { query } from '@/lib/db';
import {
  getSessionTokenFromRequest,
  hashSessionToken,
  buildSessionCookie,
  renewSessionIfNeeded,
  requireClientId,
} from '@/lib/clientAuth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const clientId = await requireClientId(request);
    if (!clientId) {
      return Response.json({ success: false, error: 'No autorizado' }, { status: 401 });
    }

    const res = await query(
      `SELECT id, email, name, phone, created_at
       FROM clients
       WHERE id = $1 AND active = true AND password_hash IS NOT NULL`,
      [Number(clientId)]
    );

    const client = res.rows[0];
    if (!client) {
      return Response.json({ success: false, error: 'Cliente no encontrado' }, { status: 404 });
    }

    const headers = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    };

    // Renovación por uso (solo si está por vencer). Nunca debe tumbar /me.
    const token = getSessionTokenFromRequest(request);
    if (token) {
      try {
        const renewedUntil = await renewSessionIfNeeded(hashSessionToken(token));
        if (renewedUntil) {
          headers['Set-Cookie'] = buildSessionCookie(token, renewedUntil);
        }
      } catch (renewErr) {
        console.warn('[me] No se pudo renovar la sesión:', renewErr.message);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        user: {
          id: client.id,
          email: client.email,
          name: client.name,
          phone: client.phone,
          clientId: client.id,
          createdAt: client.created_at,
        },
      }),
      { status: 200, headers }
    );
  } catch (err) {
    console.error('Error en me:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
