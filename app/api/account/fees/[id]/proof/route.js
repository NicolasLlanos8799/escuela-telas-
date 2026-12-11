import { query } from '@/lib/db';
import { fileResponse } from '@/lib/files';
import { withClient, fail, idParam } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withClient(async (request, ctx, client) => {
  const id = await idParam(ctx);
  const { rows } = await query(
    `SELECT fl.* FROM fees f JOIN students s ON s.id = f.student_id JOIN files fl ON fl.id = f.proof_file_id
      WHERE f.id = $1 AND s.client_id = $2`,
    [id, client.id]
  );
  return rows[0] ? fileResponse(rows[0]) : fail('No encontrado', 404);
});
