// ============================================
// lib/push.js
// Envío de Web Push al panel admin (inscripciones nuevas, bajas, pagos por
// revisar) con una notificación nativa en el celular de la dueña.
// Un solo negocio: cualquier suscripción guardada recibe el aviso.
//
// El mecanismo de entrega (deliverToSubscriptions) es genérico y lo
// reusa lib/clientPush.js para los avisos a los alumnos.
// ============================================

import webpush from 'web-push';
import { db } from '@/lib/db';

let configured = false;

/**
 * Configura web-push con las VAPID keys. Devuelve false si faltan, y en
 * ese caso no se intenta ningún envío (entorno sin push configurado).
 */
export function ensureConfigured() {
  if (configured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:soporte@example.com',
    publicKey,
    privateKey
  );
  configured = true;
  return true;
}

/**
 * Entrega `payload` (ya serializado a JSON) a cada suscripción de `subscriptions`
 * (filas con { id, endpoint, p256dh, auth }). Las suscripciones vencidas o
 * revocadas (404/410) se borran de `table`, que es la tabla de donde salieron.
 *
 * NUNCA lanza — un fallo de push jamás debe voltear el flujo que lo disparó
 * (una reserva, una cancelación, el cron de recordatorios).
 *
 * Devuelve { sent, failed, removed } para poder informarlo cuando el envío
 * sí es la acción principal (ej. un aviso manual del profesor).
 */
export async function deliverToSubscriptions(subscriptions, payload, { table }) {
  const stats = { sent: 0, failed: 0, removed: 0 };
  try {
    if (!ensureConfigured()) return stats;
    if (!subscriptions?.length) return stats;

    await Promise.all(subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        );
        stats.sent++;
      } catch (err) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          // Suscripción vencida/revocada: se borra, no tiene sentido reintentar.
          await db.from(table).delete().eq('id', sub.id);
          stats.removed++;
        } else {
          console.error('[Push] Error enviando notificación:', err);
          stats.failed++;
        }
      }
    }));
  } catch (err) {
    // Red de seguridad final: pase lo que pase, esta función no debe tumbar el flujo que la llamó.
    console.error('[Push] Error inesperado en deliverToSubscriptions:', err);
  }
  return stats;
}

/** Manda `payload` a todos los dispositivos del dueño. Nunca lanza. */
async function sendToAllSubscriptions(payload) {
  try {
    const { data: subscriptions, error } = await db.from('admin_push_subscriptions').select('*');
    if (error) {
      console.error('[Push] Error leyendo suscripciones:', error);
      return;
    }
    await deliverToSubscriptions(subscriptions, payload, { table: 'admin_push_subscriptions' });
  } catch (err) {
    console.error('[Push] Error inesperado en sendToAllSubscriptions:', err);
  }
}

/**
 * Avisa al dueño (todos sus dispositivos suscriptos): inscripción nueva,
 * baja, transferencia para revisar. Nunca lanza.
 */
export async function notifyAdminPush({ title, body, url, tag }) {
  await sendToAllSubscriptions(JSON.stringify({
    title,
    body: body || '',
    url: url || '/admin',
    tag: tag || 'escuela',
  }));
}
