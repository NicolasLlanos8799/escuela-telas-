// GET → profes con las clases que dan, sus porcentajes y cuántas alumnas tienen hoy.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { formatSchedule, todayIn, classOccurrences } from '@/lib/dates';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const settings = await getSettings();
  const { rows: teachers } = await query(
    `SELECT t.id, t.name, t.email, t.active, t.commission_percent, t.inscription_percent, t.commission_tiers, t.is_owner,
            (t.password_hash IS NOT NULL) AS has_access,
            (SELECT COUNT(DISTINCT e.student_id)::int FROM enrollments e
               WHERE e.teacher_id = t.id AND e.status = 'active' AND e.year = $1) AS students
       FROM teachers t ORDER BY t.active DESC, t.name`,
    [settings.enrollment_year]
  );
  const { rows: programs } = await query(
    `SELECT id, name, level_label, kind, teacher_id, active, starts_on::text AS starts_on, ends_on::text AS ends_on FROM programs ORDER BY sort_order, id`
  );
  const { rows: groups } = await query(
    `SELECT g.id, g.program_id, g.label, g.days, g.start_time, g.end_time, g.capacity, g.component, g.active,
            (SELECT COUNT(*)::int FROM enrollment_groups eg JOIN enrollments e ON e.id = eg.enrollment_id
              WHERE eg.group_id = g.id AND e.status IN ('pending','active') AND e.year = $1) AS taken
       FROM class_groups g ORDER BY g.sort_order, g.start_time, g.id`,
    [settings.enrollment_year]
  );
  const nowDate = todayIn(settings.timezone);
  const nowTime = new Date().toLocaleTimeString('en-GB', { timeZone: settings.timezone, hour: '2-digit', minute: '2-digit' });
  const groupsOf = (pid) => groups.filter((g) => g.program_id === pid)
    .map((g) => ({ id: g.id, label: g.label, component: g.component, active: g.active, capacity: g.capacity, taken: g.taken, schedule: formatSchedule(g.days, g.start_time, g.end_time), ...classOccurrences(g, nowDate, nowTime, programs.find((p) => p.id === pid)) }));
  return ok({
    year: settings.enrollment_year,
    programs,
    teachers: teachers.map((t) => ({
      ...t,
      commission_percent: t.commission_percent === null ? null : Number(t.commission_percent),
      inscription_percent: t.inscription_percent === null ? null : Number(t.inscription_percent),
      program_ids: programs.filter((p) => p.teacher_id === t.id).map((p) => p.id),
      classes: programs.filter((p) => p.teacher_id === t.id).map((p) => ({ ...p, groups: groupsOf(p.id) })),
      ...(() => {
        const all = programs.filter((p) => p.teacher_id === t.id && p.active).flatMap((p) => groupsOf(p.id).filter((g) => g.active).map((g) => ({ ...g, program: p.name })));
        const key = (o) => `${o.date} ${o.start}`;
        const nexts = all.filter((g) => g.next).sort((a, b) => key(a.next).localeCompare(key(b.next)));
        const lasts = all.filter((g) => g.last).sort((a, b) => key(b.last).localeCompare(key(a.last)));
        const pick = (g, o) => g && { date: o.date, start: o.start, end: o.end, program: g.program, group: [g.component, g.label].filter(Boolean).join(' · ') || null, component: g.component };
        return { next_class: pick(nexts[0], nexts[0]?.next), last_class: pick(lasts[0], lasts[0]?.last) };
      })(),
    })),
  });
});
