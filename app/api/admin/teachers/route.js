// GET → profes con las clases que dan, sus porcentajes y cuántas alumnas tienen hoy.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { formatSchedule } from '@/lib/dates';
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
  const { rows: groups } = await query(
    `SELECT g.id, g.program_id, g.label, g.days, g.start_time, g.end_time, g.capacity, g.component, g.active,
            (SELECT COUNT(*)::int FROM enrollment_groups eg JOIN enrollments e ON e.id = eg.enrollment_id
              WHERE eg.group_id = g.id AND e.status IN ('pending','active') AND e.year = $1) AS taken
       FROM class_groups g ORDER BY g.sort_order, g.start_time, g.id`,
    [settings.enrollment_year]
  );
  const groupsOf = (pid) => groups.filter((g) => g.program_id === pid)
    .map((g) => ({ id: g.id, label: g.label, component: g.component, active: g.active, capacity: g.capacity, taken: g.taken, schedule: formatSchedule(g.days, g.start_time, g.end_time) }));
  return ok({
    year: settings.enrollment_year,
    programs,
    teachers: teachers.map((t) => ({
      ...t,
      commission_percent: t.commission_percent === null ? null : Number(t.commission_percent),
      inscription_percent: t.inscription_percent === null ? null : Number(t.inscription_percent),
      program_ids: programs.filter((p) => p.teacher_id === t.id).map((p) => p.id),
      classes: programs.filter((p) => p.teacher_id === t.id).map((p) => ({ ...p, groups: groupsOf(p.id) })),
    })),
  });
});
