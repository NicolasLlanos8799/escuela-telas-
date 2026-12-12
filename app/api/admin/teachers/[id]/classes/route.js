// POST { program_ids: [..] } → deja a esta profe a cargo de exactamente esas clases.
//  · Las clases que se agregan pasan a ser de ella (aunque antes fueran de otra profe).
//  · Las que se sacan quedan sin profe.
//  · Las inscripciones activas y las cuotas todavía NO pagas (del mes en curso en
//    adelante) pasan a la profe nueva, para que la liquidación las cuente bien.
//    Las cuotas ya pagas o de meses anteriores conservan la profe con la que se cobraron.
import { transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf } from '@/lib/dates';
import { withAdmin, ok, fail, idParam } from '@/lib/api';

export const POST = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const body = await request.json();
  const ids = [...new Set((Array.isArray(body.program_ids) ? body.program_ids : []).map(Number))];
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) return fail('Clases inválidas.');

  const settings = await getSettings();
  const period = periodOf(todayIn(settings.timezone));

  const result = await transact(async (tx) => {
    const { rows: [t] } = await tx.query('SELECT id FROM teachers WHERE id = $1', [id]);
    if (!t) return null;
    if (ids.length) {
      const { rows } = await tx.query('SELECT id FROM programs WHERE id = ANY($1::int[])', [ids]);
      if (rows.length !== ids.length) throw Object.assign(new Error('Alguna clase ya no existe.'), { status: 404 });
    }
    // Se sacan las que ya no da
    await tx.query('UPDATE programs SET teacher_id = NULL WHERE teacher_id = $1 AND NOT (id = ANY($2::int[]))', [id, ids]);
    await tx.query(`UPDATE enrollments SET teacher_id = NULL WHERE teacher_id = $1 AND status IN ('pending','active') AND NOT (program_id = ANY($2::int[]))`, [id, ids]);
    await tx.query(`UPDATE fees f SET teacher_id = NULL FROM enrollments e
                     WHERE e.id = f.enrollment_id AND f.teacher_id = $1 AND f.status IN ('pending','review') AND f.period >= $3
                       AND NOT (e.program_id = ANY($2::int[]))`, [id, ids, period]);
    // Se agregan las nuevas
    if (ids.length) {
      await tx.query('UPDATE programs SET teacher_id = $1 WHERE id = ANY($2::int[])', [id, ids]);
      await tx.query(`UPDATE enrollments SET teacher_id = $1 WHERE status IN ('pending','active') AND program_id = ANY($2::int[])`, [id, ids]);
      await tx.query(`UPDATE fees f SET teacher_id = $1 FROM enrollments e
                       WHERE e.id = f.enrollment_id AND e.program_id = ANY($2::int[]) AND f.status IN ('pending','review') AND f.period >= $3`, [id, ids, period]);
    }
    return { program_ids: ids };
  });
  return result ? ok(result) : fail('No encontrada', 404);
});
