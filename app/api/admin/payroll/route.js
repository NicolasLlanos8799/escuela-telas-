// GET /api/admin/payroll?period=YYYY-MM → liquidación del mes por profe y grupo:
// cuántas cuotas están pagas, cuánto se cobró y qué le corresponde a cada profe
// según su porcentaje. La base es el valor de la cuota (sin recargos por mora
// y sin el pago único de inscripción, que queda para la escuela).
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf } from '@/lib/dates';
import { withAdmin, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request) => {
  const settings = await getSettings();
  const period = new URL(request.url).searchParams.get('period') || periodOf(todayIn(settings.timezone));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return fail('Mes inválido.', 400);

  // Una fila por cuota; el grupo sale de la inscripción (la competencia se agrupa por plan).
  const { rows } = await query(
    `SELECT f.id, f.status, (f.amount - f.inscription_amount) AS amount, f.teacher_id,
            COALESCE(t.name, 'Sin profe') AS teacher_name, t.commission_percent,
            e.kind, p.id AS program_id, p.name AS program_name,
            g.id AS group_id, g.label AS group_label, g.component
       FROM fees f
       JOIN enrollments e ON e.id = f.enrollment_id
       JOIN programs p ON p.id = e.program_id
       LEFT JOIN teachers t ON t.id = f.teacher_id
       LEFT JOIN LATERAL (
         SELECT cg.* FROM enrollment_groups eg JOIN class_groups cg ON cg.id = eg.group_id
          WHERE eg.enrollment_id = e.id ORDER BY cg.sort_order, cg.id LIMIT 1
       ) g ON e.kind = 'group'
      WHERE f.period = $1 AND f.status <> 'cancelled'`,
    [period]
  );

  const teachers = new Map();
  for (const r of rows) {
    const tKey = r.teacher_id ?? 0;
    if (!teachers.has(tKey)) {
      teachers.set(tKey, {
        teacher_id: r.teacher_id, name: r.teacher_name,
        percent: r.commission_percent === null ? null : Number(r.commission_percent),
        rows: new Map(),
      });
    }
    const t = teachers.get(tKey);
    const key = r.kind === 'plan' ? `p${r.program_id}` : `g${r.group_id}`;
    if (!t.rows.has(key)) {
      t.rows.set(key, {
        key, program: r.program_name,
        group: r.kind === 'plan' ? 'Planes de competencia' : (r.group_label || 'Horario único'),
        total: 0, paid: 0, review: 0, pending: 0, waived: 0, collected: 0,
      });
    }
    const row = t.rows.get(key);
    row.total += 1;
    const amount = Number(r.amount);
    if (r.status === 'paid') { row.paid += 1; row.collected += amount; }
    else if (r.status === 'review') row.review += 1;
    else if (r.status === 'waived') row.waived += 1;
    else row.pending += 1;
  }

  const out = [...teachers.values()].map((t) => {
    const list = [...t.rows.values()].sort((a, b) => a.program.localeCompare(b.program) || a.group.localeCompare(b.group));
    const collected = list.reduce((n, r) => n + r.collected, 0);
    const paid = list.reduce((n, r) => n + r.paid, 0);
    const total = list.reduce((n, r) => n + r.total, 0);
    const owed = t.percent === null ? null : Math.round(collected * t.percent) / 100;
    return {
      teacher_id: t.teacher_id, name: t.name, percent: t.percent,
      rows: list.map((r) => ({ ...r, owed: t.percent === null ? null : Math.round(r.collected * t.percent) / 100 })),
      total, paid, collected, owed,
    };
  }).sort((a, b) => (a.teacher_id === null) - (b.teacher_id === null) || a.name.localeCompare(b.name));

  return ok({
    period, teachers: out,
    totals: {
      collected: out.reduce((n, t) => n + t.collected, 0),
      owed: out.reduce((n, t) => n + (t.owed || 0), 0),
      paid: out.reduce((n, t) => n + t.paid, 0),
      total: out.reduce((n, t) => n + t.total, 0),
    },
  });
});
