// GET → tablero de inicio: cuotas del mes por profe + pendientes de atención + ocupación de grupos
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf } from '@/lib/dates';
import { listFees, summarize } from '@/lib/adminQueries';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const period = periodOf(today);
  const feesP = listFees({ period }, settings, today);
  const countsP = query(
    `SELECT
       (SELECT COUNT(*)::int FROM enrollments WHERE status = 'active' AND year = $1) AS active_enrollments,
       (SELECT COUNT(DISTINCT student_id)::int FROM enrollments WHERE status = 'active' AND year = $1) AS active_students,
       (SELECT COUNT(*)::int FROM enrollments WHERE status = 'pending') AS pending_enrollments,
       (SELECT COUNT(*)::int FROM students s WHERE s.docs_status = 'pendiente' AND s.dni_file_id IS NOT NULL AND s.medical_file_id IS NOT NULL) AS docs_to_review,
       (SELECT COUNT(*)::int FROM students s WHERE ((s.dni IS NOT NULL AND s.dni_file_id IS NULL) OR s.medical_file_id IS NULL)
          AND EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.status IN ('pending','active'))) AS docs_missing,
       (SELECT COUNT(*)::int FROM fees WHERE status = 'review') AS transfers_to_review,
       (SELECT COUNT(*)::int FROM waitlist WHERE status IN ('waiting','offered')) AS waitlist_open,
       (SELECT COUNT(*)::int FROM trial_classes WHERE status = 'review') AS trials_to_review`,
    [settings.enrollment_year]
  );
  const occupancyP = query(
    `SELECT g.id, p.name AS program_name, g.label, g.capacity, COALESCE(t.name, '') AS teacher_name,
            (SELECT COUNT(*)::int FROM enrollment_groups eg JOIN enrollments e ON e.id = eg.enrollment_id
              WHERE eg.group_id = g.id AND e.status IN ('pending','active') AND (e.year = $1 OR p.starts_on IS NOT NULL)) AS taken
       FROM class_groups g JOIN programs p ON p.id = g.program_id LEFT JOIN teachers t ON t.id = p.teacher_id
      WHERE g.active AND p.active ORDER BY p.sort_order, p.id, g.sort_order, g.start_time`,
    [settings.enrollment_year]
  );
  // Las tres consultas son independientes: se hacen en paralelo.
  const [fees, { rows: [counts] }, { rows: occupancy }] = await Promise.all([feesP, countsP, occupancyP]);
  return ok({ period, today, dueDay: settings.fee_due_day, counts, occupancy, ...summarize(fees) });
});
