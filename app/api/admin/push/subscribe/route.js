// ============================================
// app/api/admin/push/subscribe/route.js
// Endpoint: POST /api/admin/push/subscribe
// Guarda (o actualiza) la suscripción Web Push de este dispositivo.
// Protegido por middleware.js (requiere cookie admin_session válida).
// ============================================

import { query } from '@/lib/db';

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: 'JSON inválido' }, { status: 400 });
  }

  const { subscription, userAgent } = body || {};
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return Response.json({ success: false, error: 'Suscripción inválida' }, { status: 400 });
  }

  try {
    await query(
      `INSERT INTO admin_push_subscriptions (endpoint, p256dh, auth, user_agent, last_seen_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (endpoint) DO UPDATE
         SET p256dh = EXCLUDED.p256dh,
             auth = EXCLUDED.auth,
             user_agent = EXCLUDED.user_agent,
             last_seen_at = now()`,
      [subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, userAgent || null]
    );
  } catch (err) {
    console.error('[Push] Error guardando suscripción:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }

  return Response.json({ success: true });
}

// ============================================
// DELETE /api/admin/push/subscribe
// Borra la suscripción de este dispositivo (switch "Notificaciones push"
// apagado desde /admin/configuracion). Protegido por middleware.js.
// ============================================
export async function DELETE(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ success: false, error: 'JSON inválido' }, { status: 400 });
  }

  const { endpoint } = body || {};
  if (!endpoint) {
    return Response.json({ success: false, error: 'Falta el endpoint' }, { status: 400 });
  }

  try {
    await query(`DELETE FROM admin_push_subscriptions WHERE endpoint = $1`, [endpoint]);
  } catch (err) {
    console.error('[Push] Error borrando suscripción:', err);
    return Response.json({ success: false, error: 'Error interno' }, { status: 500 });
  }

  return Response.json({ success: true });
}
