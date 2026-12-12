import { query } from '@/lib/db';
import { fileResponse } from '@/lib/files';
import { withAdmin, fail, idParam } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const { rows } = await query(`SELECT fl.* FROM trial_classes t JOIN files fl ON fl.id = t.proof_file_id WHERE t.id = $1`, [id]);
  return rows[0] ? fileResponse(rows[0]) : fail('No hay comprobante.', 404);
});
