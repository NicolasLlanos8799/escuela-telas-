// GET → los grupos de la profe con las alumnas inscriptas (año en curso).
// Sólo lectura. No incluye DNI, archivos ni datos de pago.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn, ageOn, formatSchedule } from '@/lib/dates';
import { COMPONENT_LABELS } from '@/lib/enroll';
import { withTeacher, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withTeacher(async (request, ctx, teacher) => {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const year = Number(today.slice(0, 4));

  const { rows: groups } = await query(
    `SELECT g.id, g.label, g.days, g.start_time, g.end_time, g.capacity, g.component, g.active, p.name AS program_name, p.level_label,
            (SELECT COUNT(*)::int FROM waitlist w WHERE w.group_id = g.id AND w.status = 'waiting') AS waiting
       FROM class_groups g JOIN programs p ON p.id = g.program_id
      WHERE p.teacher_id = $1 AND p.active = true AND g.active = true
      ORDER BY p.sort_order, p.id, g.sort_order, g.start_time`,
    [teacher.id]
  );
  const { rows: roster } = await query(
    `SELECT eg.group_id, e.id AS enrollment_id, e.status, s.id AS student_id, s.first_name, s.last_name, s.birth_date,
            s.phone, s.emergency_name, s.emergency_phone, s.guardian_name, s.guardian_phone, s.medical_notes
       FROM enrollment_groups eg
       JOIN enrollments e ON e.id = eg.enrollment_id AND e.status IN ('active', 'pending') AND (e.year = $2 OR EXISTS (SELECT 1 FROM class_groups cg JOIN programs cp ON cp.id = cg.program_id WHERE cg.id = eg.group_id AND cp.starts_on IS NOT NULL))
       JOIN students s ON s.id = e.student_id
      WHERE eg.group_id = ANY($1::int[])
      ORDER BY s.last_name, s.first_name`,
    [groups.map((g) => g.id), year]
  );
  return ok({
    year,
    teacher: { id: teacher.id, name: teacher.name },
    groups: groups.map((g) => {
      const students = roster.filter((r) => r.group_id === g.id).map((r) => ({
        enrollment_id: r.enrollment_id, student_id: r.student_id, name: `${r.last_name}, ${r.first_name}`,
        age: ageOn(String(r.birth_date).slice(0, 10), today), pending: r.status === 'pending',
        phone: r.phone, emergency_name: r.emergency_name, emergency_phone: r.emergency_phone,
        guardian_name: r.guardian_name, guardian_phone: r.guardian_phone, medical_notes: r.medical_notes,
      }));
      return {
        id: g.id, label: g.label, program_name: g.program_name, level_label: g.level_label,
        component: g.component ? COMPONENT_LABELS[g.component] : null,
        schedule: formatSchedule(g.days, g.start_time, g.end_time), capacity: g.capacity, taken: students.length, waiting: g.waiting, students,
      };
    }),
  });
});
