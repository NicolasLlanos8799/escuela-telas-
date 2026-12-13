// ============================================
// lib/adminQueries.js — consultas del panel (cuotas por profe, resúmenes).
// ============================================
import { query } from '@/lib/db';
import { feeStatusOn } from '@/lib/fees';

/** Cuotas de un período con su estado de cobro a `today`. Filtros opcionales. */
export async function listFees({ period, teacherId, programId, status, search, studentId, area, season }, settings, today) {
  const where = [`f.status <> 'cancelled'`];
  const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };

  if (period) add('f.period = ?', period);
  if (studentId) add('f.student_id = ?', Number(studentId));
  if (teacherId === 'none') where.push('f.teacher_id IS NULL');
  else if (teacherId) add('f.teacher_id = ?', Number(teacherId));
  if (programId) add('e.program_id = ?', Number(programId));
  if (area === 'competencia') where.push(`p.kind = 'competencia'`);
  else if (area === 'general') where.push(`p.kind <> 'competencia'`);
  if (season === 'verano') where.push('p.starts_on IS NOT NULL');
  else if (season === 'regular') where.push('p.starts_on IS NULL');
  if (search) add(`(s.first_name || ' ' || s.last_name) ILIKE ?`, `%${String(search).trim()}%`);

  const { rows } = await query(
    `SELECT f.*, e.program_id, e.status AS enrollment_status,
            s.first_name || ' ' || s.last_name AS student_name, s.client_id,
            c.name AS client_name, c.email AS client_email, c.phone AS client_phone,
            COALESCE(t.name, 'Sin profe') AS teacher_name, p.name AS program_name, p.kind AS program_kind, (p.starts_on IS NOT NULL) AS is_season, cpl.name AS plan_name,
            (f.proof_file_id IS NOT NULL) AS has_proof
       FROM fees f
       JOIN enrollments e ON e.id = f.enrollment_id
       JOIN students s ON s.id = f.student_id
       JOIN clients c ON c.id = s.client_id
       JOIN programs p ON p.id = e.program_id
       LEFT JOIN competition_plans cpl ON cpl.id = e.plan_id
       LEFT JOIN teachers t ON t.id = f.teacher_id
      WHERE ${where.join(' AND ')}
      ORDER BY t.name NULLS LAST, s.last_name, s.first_name, f.id`,
    params
  );

  let fees = rows.map((f) => {
    const st = feeStatusOn(f, settings, today);
    const display = st.overdue ? 'overdue' : f.status; // overdue = pendiente vencida
    return { ...f, amount: Number(f.amount), due_date: String(f.due_date).slice(0, 10), ...st, display_status: display };
  });
  if (status === 'overdue') fees = fees.filter((f) => f.display_status === 'overdue');
  else if (status === 'pending') fees = fees.filter((f) => f.status === 'pending');
  else if (status) fees = fees.filter((f) => f.status === status);
  return fees;
}

/** Totales generales y por profe a partir de una lista de cuotas. */
export function summarize(fees) {
  const blank = () => ({ count: 0, paid: 0, paidAmount: 0, pending: 0, pendingAmount: 0, overdue: 0, overdueAmount: 0, blocked: 0, review: 0, reviewAmount: 0, waived: 0, expected: 0 });
  const total = blank();
  const byTeacher = new Map();
  const byMethod = {};
  for (const f of fees) {
    if (f.status === 'paid') { const m = f.paid_method || 'otro'; byMethod[m] = byMethod[m] || { count: 0, amount: 0 }; byMethod[m].count++; byMethod[m].amount += f.total; }
    const key = f.teacher_id ?? 0;
    if (!byTeacher.has(key)) byTeacher.set(key, { teacherId: f.teacher_id, teacher: f.teacher_name, ...blank() });
    const t = byTeacher.get(key);
    for (const acc of [total, t]) {
      acc.count++;
      if (f.status === 'paid') { acc.paid++; acc.paidAmount += f.total; acc.expected += f.total; }
      else if (f.status === 'review') { acc.review++; acc.reviewAmount += f.total; acc.expected += f.total; }
      else if (f.status === 'waived') { acc.waived++; }
      else if (f.status === 'pending') {
        acc.expected += f.amount;
        if (f.overdue) { acc.overdue++; acc.overdueAmount += f.total; if (f.blocked) acc.blocked++; } else { acc.pending++; acc.pendingAmount += f.total; }
      }
    }
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? r2(v) : v]));
  return { total: round(total), byMethod: Object.fromEntries(Object.entries(byMethod).map(([k, v]) => [k, { count: v.count, amount: r2(v.amount) }])), byTeacher: [...byTeacher.values()].map(round) };
}
