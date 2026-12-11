// ============================================
// lib/mercadopago.js — Checkout Pro de Mercado Pago (cobro de cuotas).
// Un solo vendedor (la escuela): alcanza con MERCADOPAGO_ACCESS_TOKEN.
// Ver MERCADOPAGO_SETUP en el README para dar de alta la aplicación y el webhook.
//
// Seguridad: el webhook NUNCA confía en el cuerpo del aviso; con el id del
// pago consulta la API (con nuestro token) y recién ahí marca la cuota.
// Si hay MERCADOPAGO_WEBHOOK_SECRET además se verifica la firma x-signature.
// ============================================
import crypto from 'crypto';
import { baseUrl } from '@/lib/settings';

const API = 'https://api.mercadopago.com';

export function mercadoPagoAvailable(settings) {
  return Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN) && settings?.mp_enabled !== false;
}

export class MercadoPagoError extends Error {}

async function mpFetch(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new MercadoPagoError(json?.message || `Mercado Pago respondió ${res.status}`);
  return json;
}

/** Fin del día de `today` en la zona de la escuela (Argentina no tiene horario de verano). */
function endOfDay(today, tz) {
  return tz === 'America/Argentina/Buenos_Aires'
    ? `${today}T23:59:59.000-03:00`
    : new Date(Date.now() + 24 * 3600 * 1000).toISOString();
}

/**
 * Crea la preferencia de pago de una cuota por `total` (recargo incluido a
 * la fecha de hoy). Vence al terminar el día: así el recargo que se cobra
 * es siempre el que corresponde al día en que se pagó.
 */
export async function createFeePreference({ fee, total, studentName, payerEmail, settings, today }) {
  const base = baseUrl();
  const pref = await mpFetch('/checkout/preferences', {
    method: 'POST',
    body: {
      items: [{
        id: `fee-${fee.id}`,
        title: `Cuota ${fee.period} — ${studentName}`.slice(0, 120),
        description: fee.description,
        quantity: 1,
        currency_id: 'ARS',
        unit_price: Number(total),
      }],
      external_reference: `fee:${fee.id}`,
      ...(payerEmail ? { payer: { email: payerEmail } } : {}),
      back_urls: {
        success: `${base}/account/cuotas?pago=ok`,
        pending: `${base}/account/cuotas?pago=pendiente`,
        failure: `${base}/account/cuotas?pago=error`,
      },
      auto_return: 'approved',
      notification_url: `${base}/api/webhooks/mercadopago`,
      binary_mode: true,
      expires: true,
      expiration_date_to: endOfDay(today, settings.timezone),
      statement_descriptor: String(settings.business_name || 'ESCUELA').toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 22),
    },
  });
  return { id: pref.id, url: pref.init_point };
}

export const getPayment = (id) => mpFetch(`/v1/payments/${encodeURIComponent(id)}`);

/** `x-signature: ts=…,v1=…` — HMAC-SHA256 de `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` */
export function verifyWebhookSignature({ signature, requestId, dataId, secret }) {
  if (!signature || !secret) return false;
  const parts = Object.fromEntries(
    signature.split(',').map((p) => {
      const i = p.indexOf('=');
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    })
  );
  if (!parts.ts || !parts.v1) return false;
  let manifest = '';
  if (dataId) manifest += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${parts.ts};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  const a = Buffer.from(parts.v1);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
