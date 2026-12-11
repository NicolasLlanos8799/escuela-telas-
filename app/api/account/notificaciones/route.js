// ============================================
// app/api/account/notificaciones/route.js
// GET   → preferencias de notificación del alumno + dispositivos con push
// PATCH → cambia { pushEnabled, emailEnabled }
//
// pushEnabled es el interruptor GENERAL (silenciar sin desuscribir los
// dispositivos). Activar/desactivar el push de un dispositivo concreto va
// por /api/account/push/subscribe.
// Protegido por middleware.js, que inyecta x-client-id.
// ============================================

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireClientId } from '@/lib/clientAuth';

export async function GET(request) {
  const clientId = await requireClientId(request);
  if (!clientId) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  try {
    const { rows } = await query(
      `SELECT c.notify_push_enabled, c.notify_email_enabled,
              (SELECT COUNT(*)::int FROM client_push_subscriptions s WHERE s.client_id = c.id) AS devices
         FROM clients c WHERE c.id = $1`,
      [clientId]
    );
    if (!rows.length) return NextResponse.json({ success: false, error: 'Cliente no encontrado' }, { status: 404 });

    const row = rows[0];
    return NextResponse.json({
      success: true,
      prefs: {
        pushEnabled: row.notify_push_enabled,
        emailEnabled: row.notify_email_enabled,
        devices: row.devices,
      },
    });
  } catch (err) {
    console.error('GET /api/account/notificaciones error:', err);
    return NextResponse.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}

export async function PATCH(request) {
  const clientId = await requireClientId(request);
  if (!clientId) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: 'JSON inválido' }, { status: 400 }); }

  const { pushEnabled, emailEnabled } = body || {};
  const updates = [];
  const vals = [];
  if (typeof pushEnabled === 'boolean') { updates.push(`notify_push_enabled = $${vals.length + 1}`); vals.push(pushEnabled); }
  if (typeof emailEnabled === 'boolean') { updates.push(`notify_email_enabled = $${vals.length + 1}`); vals.push(emailEnabled); }

  if (updates.length === 0) {
    return NextResponse.json({ success: false, error: 'Sin campos válidos para actualizar' }, { status: 400 });
  }

  try {
    updates.push('updated_at = now()');
    vals.push(clientId);
    await query(`UPDATE clients SET ${updates.join(', ')} WHERE id = $${vals.length}`, vals);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PATCH /api/account/notificaciones error:', err);
    return NextResponse.json({ success: false, error: 'Error interno' }, { status: 500 });
  }
}
