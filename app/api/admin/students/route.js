// GET → alumnas con sus inscripciones. Filtros: q (nombre/DNI), teacher, program, docs, status
import { query } from '@/lib/db';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request) => {
  const sp = new URL(request.url).searchParams;
  const where = [];
  const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };

  const q = (sp.get('q') || '').trim();
  if (q) {
    params.push(`%${q}%`);
    where.push(`((s.first_name || ' ' || s.last_name) ILIKE $${params.length} OR s.dni LIKE $${params.length} OR c.name ILIKE $${params.length})`);
  }
  if (sp.get('docs')) add('s.docs_status = ?', sp.get('docs'));
  if (sp.get('missing') === '1') where.push('((s.dni IS NOT NULL AND s.dni_file_id IS NULL) OR s.medical_file_id IS NULL)');
  if (sp.get('teacher')) add(`EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.teacher_id = ? AND e.status IN ('pending','active'))`, Number(sp.get('teacher')));
  if (sp.get('program')) add(`EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.program_id = ? AND e.status IN ('pending','active'))`, Number(sp.get('program')));
  const status = sp.get('status'); // active | pending | baja
  if (status) add(`EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.status = ?)`, status);

  const { rows: students } = await query(
    `SELECT s.id, s.first_name, s.last_name, s.dni, s.birth_date, s.docs_status, s.created_at,
            (s.dni_file_id IS NOT NULL) AS has_dni, (s.medical_file_id IS NOT NULL) AS has_medical,
            c.name AS client_name, c.email AS client_email, c.phone AS client_phone
       FROM students s JOIN clients c ON c.id = s.client_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY s.last_name, s.first_name LIMIT 500`,
    params
  );
  const { rows: enrollments } = students.length
    ? await query(
        `SELECT e.id, e.student_id, e.label, e.status, e.kind, e.monthly_fee, COALESCE(t.name, '') AS teacher_name
           FROM enrollments e LEFT JOIN teachers t ON t.id = e.teacher_id
          WHERE e.student_id = ANY($1::int[]) ORDER BY e.enrolled_at`,
        [students.map((s) => s.id)]
      )
    : { rows: [] };
  return ok({ students: students.map((s) => ({ ...s, enrollments: enrollments.filter((e) => e.student_id === s.id) })) });
});
