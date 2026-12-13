// PATCH → { action: 'paid' | 'reject' | 'waive' | 'edit' | 'reopen', ... }
//   paid:   { method: 'efectivo'|'transferencia'|'otro', applySurcharge?: boolean, amount?: number, note? }
//   reject: { note }      (comprobante de transferencia no válido)
//   waive:  { note? }     (dejar sin cargo)
//   edit:   { amount?, due_date?, note? }
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { settleFee, rejectTransfer, waiveFee, editFee, reopenFee } from '@/lib/feeOps';
import { sendPaymentReceivedEmail, sendTransferRejectedEmail } from '@/lib/emails';
import { sendPushToClient } from '@/lib/clientPush';
import { withAdmin, ok, fail, idParam } from '@/lib/api';

const METHODS = ['efectivo', 'transferencia', 'otro'];

export const PATCH = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const body = await request.json();
  const settings = await getSettings();
  const today = todayIn(settings.timezone);

  let fee;
  let already = false;
  const note = body.note ? String(body.note).slice(0, 500) : null;

  await transact(async (tx) => {
    switch (body.action) {
      case 'paid': {
        // Si la alumna subió comprobante, se entiende que pagó por transferencia.
        let method = body.method;
        if (!METHODS.includes(method)) {
          const { rows: [pf] } = await tx.query('SELECT (proof_file_id IS NOT NULL) AS has_proof FROM fees WHERE id = $1', [id]);
          if (pf?.has_proof) method = 'transferencia';
          else throw Object.assign(new Error('Elegí el medio de pago.'), { status: 400 });
        }
        const paidAmount = body.amount !== undefined && body.amount !== '' ? Number(body.amount) : undefined;
        if (paidAmount !== undefined && !(paidAmount >= 0)) throw Object.assign(new Error('Importe inválido.'), { status: 400 });
        const r = await settleFee(tx, id, { method, settings, today, applySurcharge: body.applySurcharge, paidAmount, note });
        fee = r.fee; already = r.already;
        break;
      }
      case 'reject': fee = await rejectTransfer(tx, id, note); break;
      case 'waive': fee = await waiveFee(tx, id, note); break;
      case 'reopen': fee = await reopenFee(tx, id); break;
      case 'edit': {
        const amount = body.amount !== undefined && body.amount !== '' ? Number(body.amount) : undefined;
        if (amount !== undefined && !(amount >= 0)) throw Object.assign(new Error('Importe inválido.'), { status: 400 });
        if (body.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(body.due_date)) throw Object.assign(new Error('Fecha inválida.'), { status: 400 });
        fee = await editFee(tx, id, { amount, due_date: body.due_date || undefined, note });
        break;
      }
      default:
        throw Object.assign(new Error('Acción inválida.'), { status: 400 });
    }
  });

  // Aviso a la familia (fuera de la transacción)
  if ((body.action === 'paid' && !already) || body.action === 'reject') {
    const { rows } = await query(
      `SELECT s.first_name || ' ' || s.last_name AS student_name, c.id AS client_id, c.email, c.name
         FROM students s JOIN clients c ON c.id = s.client_id WHERE s.id = $1`,
      [fee.student_id]
    );
    const who = rows[0];
    if (who) {
      const base = { to: who.email, clientName: who.name.split(' ')[0], studentName: who.student_name, fee };
      if (body.action === 'paid') {
        await Promise.allSettled([
          sendPaymentReceivedEmail(settings, base),
          sendPushToClient(who.client_id, { title: '¡Pago registrado!', body: `Cuota ${fee.period} de ${who.student_name}`, url: '/account/cuotas', tag: 'pago' }),
        ]);
      } else {
        await Promise.allSettled([
          sendTransferRejectedEmail(settings, { ...base, note }),
          sendPushToClient(who.client_id, { title: 'Transferencia sin confirmar', body: 'Revisá el motivo y volvé a subir el comprobante.', url: '/account/cuotas', tag: 'rechazo' }),
        ]);
      }
    }
  }
  return ok({ status: fee.status });
});
