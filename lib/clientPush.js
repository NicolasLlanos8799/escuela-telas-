// ============================================
// lib/clientPush.js
// Web Push hacia las familias / alumnas con cuenta (el otro lado de
// lib/push.js, que avisa a la dueña). Sólo llega a quien activó el push en
// algún dispositivo y no silenció las notificaciones (notify_push_enabled).
// Ninguna función lanza: un fallo de push jamás debe voltear el flujo que
// lo disparó (una inscripción, el cron de cuotas).
// ============================================
import { query } from '@/lib/db';
import { deliverToSubscriptions } from '@/lib/push';

const TABLE = 'client_push_subscriptions';

async function subscriptionsForClients(clientIds) {
  const ids = (clientIds || []).map(Number).filter(Number.isInteger);
  if (ids.length === 0) return [];
  try {
    const { rows } = await query(
      `SELECT s.id, s.client_id, s.endpoint, s.p256dh, s.auth
         FROM client_push_subscriptions s
         JOIN clients c ON c.id = s.client_id
        WHERE s.client_id = ANY($1::int[])
          AND c.active = true
          AND c.notify_push_enabled = true`,
      [ids]
    );
    return rows;
  } catch (err) {
    console.error('[Push] Error leyendo suscripciones:', err);
    return [];
  }
}

/** `payload`: { title, body, url, tag }. Devuelve { sent, failed, removed }. */
export async function sendPushToClients(clientIds, { title, body, url, tag }) {
  const subscriptions = await subscriptionsForClients(clientIds);
  if (subscriptions.length === 0) return { sent: 0, failed: 0, removed: 0 };
  const payload = JSON.stringify({
    title,
    body: body || '',
    url: url || '/account/dashboard',
    tag: tag || 'escuela',
  });
  return deliverToSubscriptions(subscriptions, payload, { table: TABLE });
}

export const sendPushToClient = (clientId, payload) =>
  clientId ? sendPushToClients([clientId], payload) : Promise.resolve({ sent: 0, failed: 0, removed: 0 });
