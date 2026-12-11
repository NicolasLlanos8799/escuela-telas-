// POST /api/account/auth/reset-password
// Restablece la contraseña usando el token de recuperación.
// Body: { token, password }

import { query } from '@/lib/db';
import { hashPassword, hashToken } from '@/lib/clientAuth';

export async function POST(request) {
  try {
    const { token, password } = await request.json();

    if (!token || !password) {
      return Response.json({ success: false, error: 'Token y contraseña requeridos' }, { status: 400 });
    }

    if (password.length < 8) {
      return Response.json({ success: false, error: 'La contraseña debe tener al menos 8 caracteres' }, { status: 400 });
    }

    const tokenHash = hashToken(token);

    const res = await query(
      `SELECT id FROM clients WHERE reset_token = $1 AND reset_expires > now() AND active = true`,
      [tokenHash]
    );

    if (res.rows.length === 0) {
      return Response.json({ success: false, error: 'Token inválido o expirado' }, { status: 400 });
    }

    const clientId = res.rows[0].id;
    const newHash = await hashPassword(password);

    await query(
      `UPDATE clients SET password_hash = $1, email_verified = true, reset_token = NULL, reset_expires = NULL, updated_at = now() WHERE id = $2`,
      [newHash, clientId]
    );

    // Invalidar todas las sesiones activas por seguridad
    await query('DELETE FROM client_sessions WHERE client_id = $1', [clientId]);

    return Response.json({ success: true, message: 'Contraseña restablecida correctamente' });
  } catch (err) {
    console.error('Error en reset-password:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
