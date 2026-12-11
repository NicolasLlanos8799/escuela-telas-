// POST /api/admin/catalog/{teacher|program|group|plan} → crea
import { query } from '@/lib/db';
import { ENTITIES, coerce } from '@/lib/catalogCrud';
import { withAdmin, ok, fail } from '@/lib/api';

export const POST = withAdmin(async (request, ctx) => {
  const { entity: name } = await ctx.params;
  const entity = Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : null;
  if (!entity) return fail('No encontrado', 404);
  const data = coerce(entity, await request.json(), { partial: false });
  const cols = Object.keys(data);
  const { rows } = await query(
    `INSERT INTO ${entity.table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    Object.values(data)
  );
  return ok({ item: rows[0] }, 201);
});
