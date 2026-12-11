// POST → la familia da de baja una inscripción. Body: { reason? }
import { transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { cancelEnrollment } from '@/lib/enroll';
import { sendBajaEmail } from '@/lib/emails';
import { notifyOwner } from '@/lib/notify';
import { withClient, ok, idParam } from '@/lib/api';
import { processWaitlists } from '@/lib/waitlist';

export const POST = withClient(async (request, ctx, client) => {
  const id = await idParam(ctx);
  const body = await request.json().catch(() => ({}));
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const reason = String(body.reason || '').trim().slice(0, 500) || null;

  const { enrollment, cancelledFees, studentName } = await transact(async (tx) => {
    const r = await cancelEnrollment(tx, id, { by: 'client', reason, today, clientId: client.id });
    const { rows } = await tx.query(`SELECT first_name || ' ' || last_name AS n FROM students WHERE id = $1`, [r.enrollment.student_id]);
    return { ...r, studentName: rows[0].n };
  });

  await processWaitlists(settings); // el lugar liberado se ofrece a la primera de la fila
  await Promise.allSettled([
    sendBajaEmail(settings, { to: client.email, clientName: client.name.split(' ')[0], studentName, label: enrollment.label }),
    notifyOwner(settings, {
      subject: `Baja: ${studentName}`,
      title: 'Baja de una alumna',
      paragraphs: [`${studentName} se dio de baja desde la web.`, reason ? `Motivo: ${reason}` : 'No dejó un motivo.', 'El cupo quedó libre.'],
      rows: [['Clase', enrollment.label]],
      path: `/admin/alumnas?id=${enrollment.student_id}`,
      push: { title: 'Baja de una alumna', body: `${studentName} — ${enrollment.label}`.slice(0, 160), tag: 'baja' },
    }),
  ]);
  return ok({ cancelledFees });
});
