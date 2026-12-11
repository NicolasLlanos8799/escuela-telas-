// GET /api/account/auth/verify-email?token=XXX
// Verifica el email del cliente usando el token enviado por email.

import { query } from '@/lib/db';
import { hashToken } from '@/lib/clientAuth';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');

    if (!token) {
      return Response.json({ success: false, error: 'Token requerido' }, { status: 400 });
    }

    const tokenHash = hashToken(token);

    const res = await query(
      `SELECT id FROM clients
       WHERE verify_token = $1 AND verify_expires > now() AND email_verified = false`,
      [tokenHash]
    );

    if (res.rows.length === 0) {
      return Response.json({ success: false, error: 'Token inválido o expirado' }, { status: 400 });
    }

    await query(
      `UPDATE clients SET email_verified = true, verify_token = NULL, verify_expires = NULL, updated_at = now() WHERE id = $1`,
      [res.rows[0].id]
    );

    return Response.json({ success: true, message: 'Email verificado correctamente' });
  } catch (err) {
    console.error('Error en verify-email:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
