// POST/GET → aviso de Mercado Pago (IPN / webhook). Se re-consulta el pago a la
// API de MP con nuestro token; el cuerpo del aviso nunca se toma como verdad.
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { getPayment, verifyWebhookSignature } from '@/lib/mercadopago';
import { settleFee } from '@/lib/feeOps';
import { sendPaymentReceivedEmail } from '@/lib/emails';
import { sendPushToClient } from '@/lib/clientPush';
import { notifyOwner } from '@/lib/notify';
import { formatMoney } from '@/lib/money';
import { ok, fail, handle } from '@/lib/api';

export const dynamic = 'force-dynamic';

async function processNotification(request) {
  if (!process.env.MERCADOPAGO_ACCESS_TOKEN) return ok({ ignored: 'mercadopago no configurado' });
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') body = await request.json().catch(() => ({}));

  const type = url.searchParams.get('type') || url.searchParams.get('topic') || body.type || body.topic;
  const dataId = url.searchParams.get('data.id') || url.searchParams.get('id') || body?.data?.id;
  if (type !== 'payment' || !dataId) return ok({ ignored: true }); // otros eventos: se confirman y se descartan

  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  if (secret && !verifyWebhookSignature({
    signature: request.headers.get('x-signature'),
    requestId: request.headers.get('x-request-id'),
    dataId: String(dataId),
    secret,
  })) {
    return fail('Firma inválida', 401);
  }

  const payment = await getPayment(dataId);
  const match = /^fee:(\d+)$/.exec(payment.external_reference || '');
  if (!match) return ok({ ignored: true });
  if (payment.status !== 'approved') return ok({ status: payment.status });

  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const feeId = Number(match[1]);

  const { rows: pre } = await query('SELECT amount FROM fees WHERE id = $1', [feeId]);
  if (!pre[0]) return ok({ ignored: true });
  if (Number(payment.transaction_amount) + 0.001 < Number(pre[0].amount)) {
    console.error(`[mp] pago ${payment.id} por menos del importe de la cuota ${feeId}; se deja para revisión manual`);
    return ok({ ignored: 'importe menor' });
  }

  const { fee, already } = await transact((tx) =>
    settleFee(tx, feeId, { method: 'mercadopago', settings, today, paidAmount: Number(payment.transaction_amount), mpPaymentId: String(payment.id) })
  );
  if (already) return ok({ already: true });

  const { rows } = await query(
    `SELECT s.first_name || ' ' || s.last_name AS student_name, c.id AS client_id, c.email, c.name
       FROM students s JOIN clients c ON c.id = s.client_id WHERE s.id = $1`,
    [fee.student_id]
  );
  const who = rows[0];
  if (who) {
    await Promise.allSettled([
      sendPaymentReceivedEmail(settings, { to: who.email, clientName: who.name.split(' ')[0], studentName: who.student_name, fee }),
      sendPushToClient(who.client_id, { title: '¡Pago recibido!', body: `Cuota ${fee.period} de ${who.student_name}`, url: '/account/cuotas', tag: 'pago' }),
      notifyOwner(settings, {
        subject: `Pago recibido: ${who.student_name}`,
        title: 'Pago por Mercado Pago',
        paragraphs: [`${who.student_name} pagó la cuota ${fee.period}.`],
        rows: [['Clase', fee.description], ['Importe', formatMoney(fee.paid_amount)]],
        path: `/admin/cuotas?period=${fee.period}`,
        push: { title: 'Pago recibido', body: `${who.student_name} — ${formatMoney(fee.paid_amount)}`, tag: 'pago' },
      }),
    ]);
  }
  return ok();
}

export const POST = handle(processNotification);
export const GET = handle(processNotification);
