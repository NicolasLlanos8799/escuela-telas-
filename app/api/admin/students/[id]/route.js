// GET   → ficha completa (datos, responsable, inscripciones, cuotas)
// PATCH → revisión de documentos y notas internas { docs_status, docs_note, admin_notes }
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { listFees } from '@/lib/adminQueries';
import { withAdmin, ok, fail, idParam } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const { rows } = await query(
    `SELECT s.*, (s.dni_file_id IS NOT NULL) AS has_dni, (s.medical_file_id IS NOT NULL) AS has_medical,
            c.name AS client_name, c.email AS client_email, c.phone AS client_phone
       FROM students s JOIN clients c ON c.id = s.client_id WHERE s.id = $1`,
    [id]
  );
  if (!rows[0]) return fail('No encontrada', 404);
  const { dni_file_id, medical_file_id, ...student } = rows[0];
  const { rows: enrollments } = await query(
    `SELECT e.*, COALESCE(t.name, '') AS teacher_name FROM enrollments e LEFT JOIN teachers t ON t.id = e.teacher_id
      WHERE e.student_id = $1 ORDER BY e.enrolled_at DESC`,
    [id]
  );
  const settings = await getSettings();
  const fees = await listFees({ studentId: id }, settings, todayIn(settings.timezone));
  return ok({
    student, enrollments,
    fees: fees.map((f) => ({ id: f.id, period: f.period, description: f.description, status: f.status, display_status: f.display_status, total: f.total, due_date: f.due_date })).reverse(),
  });
});

export const PATCH = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const body = await request.json();
  const sets = [];
  const params = [id];
  const set = (col, v) => { params.push(v); sets.push(`${col} = $${params.length}`); };
  if (body.docs_status !== undefined) {
    if (!['pendiente', 'aprobado', 'observado'].includes(body.docs_status)) return fail('Estado inválido.');
    set('docs_status', body.docs_status);
    set('docs_note', body.docs_status === 'observado' ? String(body.docs_note || '').slice(0, 500) || null : null);
  }
  if (body.admin_notes !== undefined) set('admin_notes', String(body.admin_notes).slice(0, 2000) || null);
  if (!sets.length) return fail('No hay cambios.');
  const { rowCount } = await query(`UPDATE students SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, params);
  return rowCount ? ok() : fail('No encontrada', 404);
});
