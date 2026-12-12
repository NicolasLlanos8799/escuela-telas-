// GET → porcentaje de asistencia de cada alumna, por clase.
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { query } from '@/lib/db';
import { report } from '@/lib/attendanceOps';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';
export const GET = withAdmin(async () => {
  const settings = await getSettings();
  const year = Number(todayIn(settings.timezone).slice(0, 4));
  const min = Number(settings.attendance_min_percent ?? 80);
  const programs = await report({ query }, { year, min });
  const { rows: groups } = await query(
    `SELECT g.id, g.label, g.component, p.name AS program_name, p.kind FROM class_groups g JOIN programs p ON p.id = g.program_id WHERE p.active AND g.active ORDER BY p.sort_order, p.id, g.sort_order, g.start_time`
  );
  return ok({ min, programs, groups });
});
