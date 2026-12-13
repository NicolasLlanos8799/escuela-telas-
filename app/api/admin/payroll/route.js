// GET /api/admin/payroll?period=YYYY-MM → liquidación del mes por profe y grupo:
// cuántas cuotas están pagas, cuánto se cobró y qué le corresponde a cada profe
// según sus porcentajes: uno para la cuota (fijo o por tramos de alumnas, ver
// lib/payroll.js) y otro para la inscripción. La base de la cuota es su valor
// sin recargos por mora; la inscripción se liquida aparte.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf } from '@/lib/dates';
import { owedTo, cleanTiers } from '@/lib/payroll';
import { feeStatusOn } from '@/lib/fees';
import { diffDays } from '@/lib/dates';
import { withAdmin, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request) => {
  const settings = await getSettings();
  const sp = new URL(request.url).searchParams;
  const period = sp.get('period') || periodOf(todayIn(settings.timezone));
  const area = sp.get('area'); // general | competencia
  const season = sp.get('season'); // verano | regular
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return fail('Mes inválido.', 400);

  // Una fila por cuota; el grupo sale de la inscripción (la competencia se agrupa por plan).
  const todayStr = todayIn(settings.timezone);
  const { rows } = await query(
    `SELECT f.id, f.status, f.paid_method, f.surcharge, (f.amount - f.inscription_amount) AS amount, f.inscription_amount, f.student_id, f.teacher_id,
            COALESCE(t.name, 'Sin profe') AS teacher_name, t.commission_percent, t.inscription_percent, t.commission_tiers, t.is_owner,
            e.kind, e.plan_id, cpl.name AS plan_name, p.kind AS program_kind, p.id AS program_id, p.name AS program_name,
            g.id AS group_id, g.label AS group_label, g.component,
            f.amount AS fee_amount, f.due_date::text AS due_date, f.surcharge, f.paid_amount, f.paid_at, f.description,
            s.first_name || ' ' || s.last_name AS student_name
       FROM fees f
       JOIN enrollments e ON e.id = f.enrollment_id
       JOIN programs p ON p.id = e.program_id
       JOIN students s ON s.id = f.student_id
       LEFT JOIN competition_plans cpl ON cpl.id = e.plan_id
       LEFT JOIN teachers t ON t.id = f.teacher_id
       LEFT JOIN LATERAL (
         SELECT cg.* FROM enrollment_groups eg JOIN class_groups cg ON cg.id = eg.group_id
          WHERE eg.enrollment_id = e.id ORDER BY cg.sort_order, cg.id LIMIT 1
       ) g ON e.kind = 'group'
      WHERE f.period = $1 AND f.status <> 'cancelled'
        ${area === 'competencia' ? `AND p.kind = 'competencia'` : area === 'general' ? `AND p.kind <> 'competencia'` : ''}
        ${season === 'verano' ? 'AND p.starts_on IS NOT NULL' : season === 'regular' ? 'AND p.starts_on IS NULL' : ''}`,
    [period]
  );

  const teachers = new Map();
  const areas = { general: { collected: 0, paid: 0, total: 0 }, competencia: { collected: 0, paid: 0, total: 0 } };
  const byMethod = {};
  for (const r of rows) {
    if (r.status === 'paid') { const m = r.paid_method || 'otro'; byMethod[m] = (byMethod[m] || 0) + Number(r.amount) + Number(r.inscription_amount); }
    const a = areas[r.program_kind === 'competencia' ? 'competencia' : 'general'];
    a.total += 1;
    if (r.status === 'paid') { a.paid += 1; a.collected += Number(r.amount) + Number(r.inscription_amount); }
    const tKey = r.teacher_id ?? 0;
    if (!teachers.has(tKey)) {
      teachers.set(tKey, {
        teacher_id: r.teacher_id, name: r.teacher_name, is_owner: Boolean(r.is_owner),
        profile: { commission_percent: r.commission_percent, inscription_percent: r.inscription_percent, commission_tiers: r.commission_tiers },
        students: new Set(),
        rows: new Map(),
      });
    }
    const t = teachers.get(tKey);
    const key = r.kind === 'plan' ? `plan${r.plan_id}` : `g${r.group_id}`;
    if (!t.rows.has(key)) {
      t.rows.set(key, {
        key, program: r.program_name,
        group: r.kind === 'plan' ? (r.plan_name || 'Plan') : (r.group_label || 'Horario único'),
        total: 0, paid: 0, review: 0, pending: 0, waived: 0, collected: 0, inscription: 0, students: [],
      });
    }
    const row = t.rows.get(key);
    row.total += 1;
    const st = feeStatusOn({ status: r.status, amount: r.fee_amount, due_date: r.due_date, surcharge: r.surcharge, paid_amount: r.paid_amount }, settings, todayStr);
    row.students.push({
      fee_id: r.id, student_id: r.student_id, name: r.student_name, detail: r.kind === 'plan' ? r.description : null,
      status: r.status, overdue: st.overdue, blocked: st.blocked,
      days_late: st.overdue ? diffDays(r.due_date, todayStr) : 0,
      due_date: r.due_date, total: st.total, paid_at: r.paid_at,
    });
    const amount = Number(r.amount);
    if (r.status === 'paid') { row.paid += 1; row.collected += amount; row.inscription += Number(r.inscription_amount); t.students.add(r.student_id); }
    else if (r.status === 'review') row.review += 1;
    else if (r.status === 'waived') row.waived += 1;
    else row.pending += 1;
  }

  const out = [...teachers.values()].map((t) => {
    const list = [...t.rows.values()].sort((a, b) => a.program.localeCompare(b.program) || a.group.localeCompare(b.group));
    const collected = list.reduce((n, r) => n + r.collected, 0);
    const inscription = list.reduce((n, r) => n + r.inscription, 0);
    const paid = list.reduce((n, r) => n + r.paid, 0);
    const total = list.reduce((n, r) => n + r.total, 0);
    const students = t.students.size; // alumnas distintas con cuota paga: define el tramo
    const hasProfile = t.teacher_id !== null;
    const sum = hasProfile ? owedTo(t.profile, { fee: collected, inscription }, students) : { percent: null, inscriptionPercent: 0, fee: null, inscription: 0, total: null };
    return {
      teacher_id: t.teacher_id, name: t.name, is_owner: t.is_owner,
      percent: sum.percent, inscriptionPercent: sum.inscriptionPercent,
      basePercent: t.profile?.commission_percent == null ? null : Number(t.profile.commission_percent),
      tiers: cleanTiers(t.profile?.commission_tiers),
      students,
      rows: list.map((r) => {
        r.students.sort((a, b) => (b.overdue - a.overdue) || a.name.localeCompare(b.name));
        const o = hasProfile ? owedTo(t.profile, { fee: r.collected, inscription: r.inscription }, students) : { total: null };
        return { ...r, owed: o.total };
      }),
      total, paid, collected, inscription, owedFee: sum.fee, owedInscription: sum.inscription, owed: sum.total,
    };
  }).sort((a, b) => (a.teacher_id === null) - (b.teacher_id === null) || a.name.localeCompare(b.name));

  return ok({
    period, areas, byMethod, teachers: out,
    totals: {
      collected: out.reduce((n, t) => n + t.collected + t.inscription, 0),
      owed: out.filter((t) => !t.is_owner).reduce((n, t) => n + (t.owed || 0), 0), // la dueña no se paga a sí misma
      ownerOwed: out.filter((t) => t.is_owner).reduce((n, t) => n + (t.owed || 0), 0),
      paid: out.reduce((n, t) => n + t.paid, 0),
      total: out.reduce((n, t) => n + t.total, 0),
    },
  });
});
