// ============================================
// app/api/account/push/subscribe/route.js
// POST   → guarda (o actualiza) la suscripción Web Push de ESTE dispositivo
//          para el alumno logueado.
// DELETE → borra la suscripción de este dispositivo.
// Protegido por middleware.js, que inyecta x-client-id.
// ============================================

import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireClientId } from '@/lib/clientAuth';

export async function POST(request) {
  const clientId = await requireClientId(request);
  if (!clientId) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: 'JSON inválido' }, { status: 400 }); }

  const { subscription, userAgent } = body || {};
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return NextResponse.json({ success: false, error: 'Suscripción inválida' }, { status: 400 });
  }

  try {
    // El endpoint es único a nivel global: si en este teléfono había otra
    // cuenta, la suscripción se reasigna en vez de duplicarse, así el alumno
    // anterior deja de recibir avisos que ya no son suyos.
    await query(
      `INSERT INTO client_push_subscriptions (client_id, endpoint, p256dh, auth, user_agent, last_seen_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (endpoint) DO UPDATE
         SET client_id    = EXCLUDED.client_id,
             p256dh       = EXCLUDED.p256dh,
             auth         = EXCLUDED.auth,
             user_agent   = EXCLUDED.user_agent,
             last_seen_at = now()`,
      [clientId, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, userAgent || null]
    );

    // Activar el push en un dispositivo reenciende el interruptor general:
    // si el alumno lo había apagado, este gesto dice lo contrario.
    await query('UPDATE clients SET notify_push_enabled = true, updated_at = now() WHERE id = $1', [clientId]);
  } catch (err) {
    console.error('[Push] Error guardando suscripción de alumno:', err);
    return NextResponse.json({ success: false, error: 'Error interno' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(request) {
  const clientId = await requireClientId(request);
  if (!clientId) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });

  let body;
  try { body = await request.json(); } catch { return NextResponse.json({ success: false, error: 'JSON inválido' }, { status: 400 }); }

  const { endpoint } = body || {};
  if (!endpoint) return NextResponse.json({ success: false, error: 'Falta el endpoint' }, { status: 400 });

  try {
    await query(
      'DELETE FROM client_push_subscriptions WHERE endpoint = $1 AND client_id = $2',
      [endpoint, clientId]
    );

    // Sin dispositivos suscriptos no hay push posible: se apaga el
    // interruptor general para que el estado guardado refleje la realidad.
    const { rows } = await query(
      'SELECT COUNT(*)::int AS n FROM client_push_subscriptions WHERE client_id = $1',
      [clientId]
    );
    if ((rows[0]?.n ?? 0) === 0) {
      await query('UPDATE clients SET notify_push_enabled = false, updated_at = now() WHERE id = $1', [clientId]);
    }
  } catch (err) {
    console.error('[Push] Error borrando suscripción de alumno:', err);
    return NextResponse.json({ success: false, error: 'Error interno' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
