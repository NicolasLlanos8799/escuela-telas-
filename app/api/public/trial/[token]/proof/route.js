// POST (multipart) → "ya transferí": sube el comprobante y la reserva pasa a revisión.
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { isUuid, readUpload, saveFile, deleteFile } from '@/lib/files';
import { notifyOwner } from '@/lib/notify';
import { formatMoney } from '@/lib/money';
import { checkRateLimit } from '@/lib/rateLimit';
import { handle, ok, fail } from '@/lib/api';

export const POST = handle(async (request, ctx) => {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  if (!checkRateLimit(ip, 'trial-proof', 10, 60 * 60 * 1000).allowed) return fail('Demasiados intentos. Probá más tarde.', 429);

  const { token } = await ctx.params;
  if (!isUuid(token)) return fail('No encontramos esa reserva.', 404);
  const form = await request.formData();
  const proof = await readUpload(form.get('file'), 'El comprobante');
  if (!proof) return fail('Subí el comprobante de la transferencia.');

  const trial = await transact(async (tx) => {
    const { rows: [t] } = await tx.query('SELECT * FROM trial_classes WHERE token = $1 FOR UPDATE', [token]);
    if (!t) return null;
    if (!['pending', 'review'].includes(t.status)) throw Object.assign(new Error('Esta reserva ya no admite comprobantes.'), { status: 409 });
    const fileId = await saveFile(tx, proof);
    await deleteFile(tx, t.proof_file_id); // si reemplaza uno anterior
    const { rows: [up] } = await tx.query(
      `UPDATE trial_classes SET status = 'review', proof_file_id = $2, submitted_at = now(), paid_method = 'transferencia', note = NULL WHERE id = $1 RETURNING *`,
      [t.id, fileId]
    );
    return up;
  });
  if (!trial) return fail('No encontramos esa reserva.', 404);

  const settings = await getSettings();
  await notifyOwner(settings, {
    subject: `Comprobante de clase de prueba: ${trial.full_name}`,
    title: 'Comprobante para revisar',
    paragraphs: [`${trial.full_name} informó el pago de su clase de prueba.`],
    rows: [['Clase', trial.label], ['Importe', formatMoney(trial.amount)]],
    path: '/admin/pruebas',
    push: { title: 'Comprobante de clase de prueba', body: trial.full_name, tag: 'prueba-pago' },
  });
  return ok({ status: trial.status });
});
