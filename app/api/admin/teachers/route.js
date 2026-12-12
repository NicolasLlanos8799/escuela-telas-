// GET → profes con las clases que dan, sus porcentajes y cuántas alumnas tienen hoy.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const settings = await getSettings();
  const { rows: teachers } = await query(
    `SELECT t.id, t.name, t.email, t.active, t.commission_percent, t.inscription_percent, t.commission_tiers,
            (t.password_hash IS NOT NULL) AS has_access,
            (SELECT COUNT(DISTINCT e.student_id)::int FROM enrollments e
               WHERE e.teacher_id = t.id AND e.status = 'active' AND e.year = $1) AS students
       FROM teachers t ORDER BY t.active DESC, t.name`,
    [settings.enrollment_year]
  );
  const { rows: programs } = await query(
    `SELECT id, name, level_label, kind, teacher_id, active FROM programs ORDER BY sort_order, id`
  );
  return ok({
    year: settings.enrollment_year,
    programs,
    teachers: teachers.map((t) => ({
      ...t,
      commission_percent: t.commission_percent === null ? null : Number(t.commission_percent),
      inscription_percent: t.inscription_percent === null ? null : Number(t.inscription_percent),
      program_ids: programs.filter((p) => p.teacher_id === t.id).map((p) => p.id),
    })),
  });
});
