// PATCH  → edita (con `apply_to_existing: true` en grupos/planes, el nuevo
//          precio también se aplica a las inscripciones vigentes y a las
//          cuotas impagas del mes en curso y siguientes)
// DELETE → borra si nadie lo usó; si ya tiene historia, hay que desactivarlo
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf } from '@/lib/dates';
import { ENTITIES, coerce } from '@/lib/catalogCrud';
import { withAdmin, ok, fail, idParam } from '@/lib/api';
import { processWaitlists } from '@/lib/waitlist';

export const PATCH = withAdmin(async (request, ctx) => {
  const { entity: name } = await ctx.params;
  const entity = Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : null;
  if (!entity) return fail('No encontrado', 404);
  const id = await idParam(ctx);
  const body = await request.json();
  const data = coerce(entity, body, { partial: true });
  const cols = Object.keys(data);
  if (!cols.length) return fail('No hay cambios.');
  if (name === 'program' && data.discipline_id === null) return fail('Elegí la disciplina de la clase.');

  const result = await transact(async (tx) => {
    const { rows } = await tx.query(
      `UPDATE ${entity.table} SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${cols.length + 1} RETURNING *`,
      [...Object.values(data), id]
    );
    if (!rows[0]) return null;

    let updatedEnrollments = 0;
    if (body.apply_to_existing && 'monthly_fee' in data && (name === 'group' || name === 'plan')) {
      const settings = await getSettings();
      const period = periodOf(todayIn(settings.timezone));
      const scope = name === 'group'
        ? `e.kind = 'group' AND e.id IN (SELECT enrollment_id FROM enrollment_groups WHERE group_id = $2)`
        : `e.plan_id = $2`;
      const upd = await tx.query(
        `UPDATE enrollments e SET monthly_fee = $1 WHERE e.status IN ('pending','active') AND ${scope} RETURNING e.id`,
        [data.monthly_fee, id]
      );
      updatedEnrollments = upd.rowCount;
      if (upd.rowCount) {
        await tx.query(
          `UPDATE fees SET amount = $1 WHERE status = 'pending' AND period >= $2 AND enrollment_id = ANY($3::int[])`,
          [data.monthly_fee, period, upd.rows.map((r) => r.id)]
        );
      }
    }
    return { item: rows[0], updatedEnrollments };
  });
  // Más cupo o un grupo reactivado puede abrir lugar para la lista de espera.
  if (result && (name === 'group' || name === 'program')) await processWaitlists(await getSettings());
  return result ? ok(result) : fail('No encontrado', 404);
});

export const DELETE = withAdmin(async (request, ctx) => {
  const { entity: name } = await ctx.params;
  const entity = Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : null;
  if (!entity) return fail('No encontrado', 404);
  const id = await idParam(ctx);
  const { rows } = await query(entity.inUse, [id]);
  if (Number(rows[0].n) > 0) return fail(entity.inUseMessage || 'Ya tiene inscripciones o historial: no se puede borrar. Desactivalo para que no aparezca más.', 409);
  const del = await query(`DELETE FROM ${entity.table} WHERE id = $1`, [id]);
  return del.rowCount ? ok() : fail('No encontrado', 404);
});
