// GET → ver el DNI o el certificado médico (sólo el panel admin)
import { query } from '@/lib/db';
import { fileResponse } from '@/lib/files';
import { withAdmin, fail, idParam } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const { kind } = await ctx.params;
  const col = { dni: 'dni_file_id', certificado: 'medical_file_id' }[kind];
  if (!col) return fail('No encontrado', 404);
  const { rows } = await query(`SELECT f.* FROM students s JOIN files f ON f.id = s.${col} WHERE s.id = $1`, [id]);
  return rows[0] ? fileResponse(rows[0]) : fail('No hay archivo cargado.', 404);
});
