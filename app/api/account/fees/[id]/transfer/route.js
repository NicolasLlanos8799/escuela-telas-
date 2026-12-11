// POST → "ya transferí": sube el comprobante y la cuota pasa a revisión.
// El recargo (si corresponde) queda fijado por la fecha de HOY.
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { readUpload, saveFile } from '@/lib/files';
import { submitTransfer, FeeError } from '@/lib/feeOps';
import { notifyOwner } from '@/lib/notify';
import { formatMoney } from '@/lib/money';
import { withClient, ok, fail, idParam } from '@/lib/api';

export const POST = withClient(async (request, ctx, client) => {
  const id = await idParam(ctx);
  const form = await request.formData();
  const proof = await readUpload(form.get('file'), 'El comprobante');
  if (!proof) return fail('Subí el comprobante de la transferencia.');

  const settings = await getSettings();
  const today = todayIn(settings.timezone);

  const { rows } = await query(
    `SELECT f.id, s.first_name || ' ' || s.last_name AS student_name
       FROM fees f JOIN students s ON s.id = f.student_id WHERE f.id = $1 AND s.client_id = $2`,
    [id, client.id]
  );
  if (!rows[0]) throw new FeeError('Cuota no encontrada.', 404);

  const fee = await transact(async (tx) => {
    const fileId = await saveFile(tx, proof);
    return submitTransfer(tx, id, { proofFileId: fileId, settings, today, note: String(form.get('note') || '').slice(0, 300) || null });
  });

  await notifyOwner(settings, {
    subject: `Transferencia para revisar: ${rows[0].student_name}`,
    title: 'Comprobante para revisar',
    paragraphs: [`${rows[0].student_name} informó una transferencia.`],
    rows: [['Cuota', `${fee.period} — ${fee.description}`], ['Importe', formatMoney(Number(fee.amount) + Number(fee.surcharge))]],
    path: `/admin/cuotas?status=review`,
    push: { title: 'Transferencia para revisar', body: `${rows[0].student_name} — ${formatMoney(Number(fee.amount) + Number(fee.surcharge))}`, tag: 'transferencia' },
  });
  return ok({ status: fee.status });
});
