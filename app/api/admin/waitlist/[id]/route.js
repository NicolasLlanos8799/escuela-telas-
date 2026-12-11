// PATCH { action: 'cancel' | 'enroll' }
//   cancel → la saca de la fila (y si tenía un lugar reservado, pasa a la siguiente)
//   enroll → la inscribe ya en ese grupo, aunque se pase del cupo
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { enrollStudent, EnrollError } from '@/lib/enroll';
import { leaveWaitlist, processWaitlists } from '@/lib/waitlist';
import { sendEnrollmentEmail } from '@/lib/emails';
import { withAdmin, ok, fail, idParam } from '@/lib/api';

export const PATCH = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const { action } = await request.json().catch(() => ({}));
  const settings = await getSettings();

  if (action === 'cancel') {
    await leaveWaitlist(id);
    await processWaitlists(settings);
    return ok();
  }
  if (action === 'enroll') {
    const today = todayIn(settings.timezone);
    const out = await transact(async (tx) => {
      const { rows } = await tx.query(
        `SELECT w.group_id, s.* FROM waitlist w JOIN students s ON s.id = w.student_id
          WHERE w.id = $1 AND w.status IN ('waiting', 'offered') FOR UPDATE OF w`,
        [id]
      );
      const { group_id, ...student } = rows[0] || {};
      if (!rows[0]) throw new EnrollError('No encontramos esa anotación.', 404);
      const enrollments = await enrollStudent(tx, { student, selections: [{ groupId: group_id }], settings, today, options: { admin: true, force: true } });
      return { student, enrollments };
    });
    const { rows } = await query('SELECT name, email FROM clients WHERE id = $1', [out.student.client_id]);
    if (rows[0]?.email) {
      await sendEnrollmentEmail(settings, { to: rows[0].email, clientName: rows[0].name.split(' ')[0], studentName: `${out.student.first_name} ${out.student.last_name}`, enrollments: out.enrollments, docsMissing: [] });
    }
    return ok({ enrollments: out.enrollments.map((e) => ({ id: e.id, label: e.label })) });
  }
  return fail('Acción inválida.');
});
