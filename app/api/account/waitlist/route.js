// GET  → la lista de espera de la familia (con puesto en la fila / oferta vigente).
// POST { studentId | student, groupId } → anota a una alumna en un grupo completo.
//      Si la alumna es nueva se crea con sus datos (los archivos se suben después).
import { transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { validateStudent, ValidationError, withHolder, studentRules } from '@/lib/students';
import { EnrollError } from '@/lib/enroll';
import { insertStudent } from '@/lib/studentOps';
import { joinWaitlist, listWaitlistForClient } from '@/lib/waitlist';
import { notifyOwner } from '@/lib/notify';
import { withClient, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withClient(async (request, ctx, client) => ok({ entries: await listWaitlistForClient(client.id) }));

export const POST = withClient(async (request, ctx, client) => {
  const body = await request.json().catch(() => ({}));
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const groupId = Number(body.groupId);
  if (!Number.isInteger(groupId)) throw new EnrollError('Elegí un grupo.');

  const { entry, student } = await transact(async (tx) => {
    let st;
    if (body.studentId) {
      const { rows } = await tx.query('SELECT * FROM students WHERE id = $1 AND client_id = $2 FOR UPDATE', [Number(body.studentId), client.id]);
      st = rows[0];
      if (!st) throw new EnrollError('Alumna no encontrada.', 404);
    } else {
      const s = validateStudent(withHolder(body.student || {}, client), today, studentRules(body.student));
      if (!body.student?.accept_terms) throw new ValidationError('Tenés que aceptar las condiciones.', { accept_terms: 'Aceptá las condiciones.' });
      st = await insertStudent(tx, client.id, s);
    }
    const e = await joinWaitlist(tx, { student: st, groupId, settings, today });
    return { entry: e, student: st };
  });

  await notifyOwner(settings, {
    subject: `Lista de espera: ${student.first_name} ${student.last_name}`,
    title: 'Nueva anotación en lista de espera',
    paragraphs: [`${student.first_name} ${student.last_name} se anotó en la lista de espera de un grupo completo.`],
    path: '/admin/espera',
  });
  return ok({ position: entry.position, studentId: student.id }, 201);
});
