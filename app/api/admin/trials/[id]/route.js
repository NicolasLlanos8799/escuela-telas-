// PATCH { action, method?, note? }
//   paid     → confirma el pago (transferencia o efectivo)       pending|review → paid
//   reject   → rechaza el comprobante, vuelve a pendiente       review → pending
//   attended → vino a la clase                                    paid → attended
//   cancel   → cancela la reserva y libera el lugar               cualquiera menos attended → cancelled
import { transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { deleteFile } from '@/lib/files';
import { sendTrialPaidEmail, sendTrialRejectedEmail } from '@/lib/emails';
import { withAdmin, ok, fail, idParam } from '@/lib/api';

const conflict = (msg) => Object.assign(new Error(msg), { status: 409 });

export const PATCH = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const { action, method, note } = await request.json();
  const cleanNote = String(note || '').trim().slice(0, 300) || null;

  const result = await transact(async (tx) => {
    const { rows: [t] } = await tx.query('SELECT * FROM trial_classes WHERE id = $1 FOR UPDATE', [id]);
    if (!t) return null;
    let row;
    if (action === 'paid') {
      if (!['pending', 'review'].includes(t.status)) throw conflict('Esta reserva no está esperando pago.');
      const m = ['transferencia', 'efectivo'].includes(method) ? method : (t.paid_method || 'transferencia');
      ({ rows: [row] } = await tx.query(`UPDATE trial_classes SET status = 'paid', paid_at = now(), paid_method = $2, note = NULL WHERE id = $1 RETURNING *`, [id, m]));
    } else if (action === 'reject') {
      if (t.status !== 'review') throw conflict('Esta reserva no tiene un comprobante para rechazar.');
      await deleteFile(tx, t.proof_file_id);
      ({ rows: [row] } = await tx.query(`UPDATE trial_classes SET status = 'pending', proof_file_id = NULL, submitted_at = NULL, paid_method = NULL, note = $2 WHERE id = $1 RETURNING *`, [id, cleanNote || 'Comprobante rechazado']));
    } else if (action === 'attended') {
      if (t.status !== 'paid') throw conflict('Sólo se marca asistencia en reservas confirmadas.');
      ({ rows: [row] } = await tx.query(`UPDATE trial_classes SET status = 'attended' WHERE id = $1 RETURNING *`, [id]));
    } else if (action === 'cancel') {
      if (['attended', 'cancelled'].includes(t.status)) throw conflict('Esta reserva ya no se puede cancelar.');
      ({ rows: [row] } = await tx.query(`UPDATE trial_classes SET status = 'cancelled', note = COALESCE($2, note) WHERE id = $1 RETURNING *`, [id, cleanNote]));
    } else {
      throw Object.assign(new Error('Acción inválida.'), { status: 400 });
    }
    return row;
  });
  if (!result) return fail('No encontrada', 404);

  const settings = await getSettings();
  if (action === 'paid') await sendTrialPaidEmail(settings, { trial: result }).catch(() => {});
  if (action === 'reject') await sendTrialRejectedEmail(settings, { trial: result, note: result.note }).catch(() => {});
  return ok({ trial: { id: result.id, status: result.status } });
});
