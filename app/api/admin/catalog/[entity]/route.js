// POST /api/admin/catalog/{teacher|program|group|plan} → crea
import { query } from '@/lib/db';
import { ENTITIES, coerce, slugify } from '@/lib/catalogCrud';
import { withAdmin, ok, fail } from '@/lib/api';

export const POST = withAdmin(async (request, ctx) => {
  const { entity: name } = await ctx.params;
  const entity = Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : null;
  if (!entity) return fail('No encontrado', 404);
  const data = coerce(entity, await request.json(), { partial: false });
  if (name === 'program' && !data.discipline_id) {
    // Obligatoria desde que existe la tabla (antes de aplicar el esquema no se puede pedir)
    const { rows: [t] } = await query(`SELECT to_regclass('disciplines') IS NOT NULL AS ready`);
    if (t.ready) return fail('Elegí la disciplina de la clase.');
  }
  if (name === 'discipline') {
    // Se fija al crearla y no cambia al renombrar, para no romper enlaces.
    const base = slugify(data.title);
    const { rows: used } = await query('SELECT slug FROM disciplines');
    const taken = new Set(used.map((r) => r.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
    data.slug = slug;
    const { rows: [last] } = await query('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM disciplines');
    data.sort_order = Number(last.n);
  }
  const cols = Object.keys(data);
  const { rows } = await query(
    `INSERT INTO ${entity.table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    Object.values(data)
  );
  return ok({ item: rows[0] }, 201);
});
