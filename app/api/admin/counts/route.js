// GET → sólo los contadores de pendientes (insignias del menú). Sin cuotas ni ocupación.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const settings = await getSettings();
  const { rows: [counts] } = await query(
    `SELECT
       (SELECT COUNT(*)::int FROM enrollments WHERE status = 'pending') AS pending_enrollments,
       (SELECT COUNT(*)::int FROM students s WHERE s.docs_status = 'pendiente' AND s.dni_file_id IS NOT NULL AND s.medical_file_id IS NOT NULL) AS docs_to_review,
       (SELECT COUNT(*)::int FROM fees WHERE status = 'review') AS transfers_to_review,
       (SELECT COUNT(*)::int FROM waitlist WHERE status IN ('waiting','offered')) AS waitlist_open,
       (SELECT COUNT(*)::int FROM trial_classes WHERE status = 'review') AS trials_to_review`
  );
  return ok({ counts });
});
