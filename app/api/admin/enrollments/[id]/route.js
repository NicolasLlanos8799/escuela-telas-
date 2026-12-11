// PATCH { action: 'approve' | 'reject' | 'baja', reason? }
import { transact, query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { approveEnrollment, rejectEnrollment, cancelEnrollment } from '@/lib/enroll';
import { sendEnrollmentApprovedEmail, sendBajaEmail } from '@/lib/emails';
import { sendPushToClient } from '@/lib/clientPush';
import { withAdmin, ok, fail, idParam } from '@/lib/api';
import { processWaitlists } from '@/lib/waitlist';

export const PATCH = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const { action, reason } = await request.json();
  const settings = await getSettings();
  const today = todayIn(settings.timezone);

  const result = await transact(async (tx) => {
    if (action === 'approve') return { enrollment: await approveEnrollment(tx, id, settings, today) };
    if (action === 'reject') return { enrollment: await rejectEnrollment(tx, id, reason) };
    if (action === 'baja') return cancelEnrollment(tx, id, { by: 'admin', reason, today });
    return null;
  });
  if (!result) return fail('Acción inválida.');

  const { rows } = await query(
    `SELECT s.first_name || ' ' || s.last_name AS student_name, c.id AS client_id, c.email, c.name
       FROM students s JOIN clients c ON c.id = s.client_id WHERE s.id = $1`,
    [result.enrollment.student_id]
  );
  const who = rows[0];
  if (who) {
    const base = { to: who.email, clientName: who.name.split(' ')[0], studentName: who.student_name, label: result.enrollment.label };
    if (action === 'approve') {
      await Promise.allSettled([
        sendEnrollmentApprovedEmail(settings, base),
        sendPushToClient(who.client_id, { title: '¡Lugar confirmado!', body: `${who.student_name}: ${result.enrollment.label}`.slice(0, 140), url: '/account/cuotas', tag: 'aprobada' }),
      ]);
    } else if (action === 'baja') {
      await sendBajaEmail(settings, base);
    }
  }
  if (action === 'baja' || action === 'reject') await processWaitlists(settings);
  return ok({ status: result.enrollment.status, cancelledFees: result.cancelledFees ?? 0 });
});
