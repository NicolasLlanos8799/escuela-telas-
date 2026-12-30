// ============================================
// lib/renewals.js — renovación anual.
//
// La escuela abre la renovación (`renewal_open`, para `renewal_year` = año
// siguiente). Mientras está abierta, cada familia puede renovar con un click las
// inscripciones activas del año en curso: se crean las del año siguiente en el
// MISMO grupo, con el precio vigente. Las inscripciones nuevas siguen yendo al año
// en curso, así que los lugares de las alumnas actuales no se los saca nadie.
// Al cerrar la renovación se pasa `enrollment_year` al año siguiente y se abre la
// inscripción general con lo que haya quedado.
//
// Las cuotas del año nuevo las genera el cron a partir de enero.
// ============================================
import { query, transact } from '@/lib/db';
import { enrollStudent } from '@/lib/enroll';
import { todayIn } from '@/lib/dates';
import { sendRenewalOpenEmail } from '@/lib/emails';
import { sendPushToClient } from '@/lib/clientPush';

export const renewalActive = (settings) => Boolean(settings.renewal_open && settings.renewal_year);

/** Inscripciones renovables de una familia (o de todas, con clientId null) y si ya se renovaron. */
export async function listRenewable(settings, clientId = null) {
  if (!renewalActive(settings)) return [];
  const { rows } = await query(
    `SELECT e.id, e.student_id, e.kind, e.program_id, e.plan_id, e.shift, e.label, e.monthly_fee, e.teacher_id,
            s.first_name, s.last_name, s.client_id,
            (SELECT cp.all_shifts FROM competition_plans cp WHERE cp.id = e.plan_id) AS all_shifts_plan,
            (SELECT json_agg(eg.group_id ORDER BY eg.group_id) FROM enrollment_groups eg WHERE eg.enrollment_id = e.id) AS group_ids,
            (SELECT n.id FROM enrollments n WHERE n.student_id = e.student_id AND n.program_id = e.program_id
                AND n.year = $2 AND n.status IN ('pending', 'active') LIMIT 1) AS renewed_id
       FROM enrollments e JOIN students s ON s.id = e.student_id
      WHERE e.year = $1 AND e.status = 'active' AND ($3::int IS NULL OR s.client_id = $3)
        AND NOT EXISTS (SELECT 1 FROM programs pr WHERE pr.id = e.program_id AND pr.starts_on IS NOT NULL)
      ORDER BY s.last_name, s.first_name, e.id`,
    [Number(settings.enrollment_year), Number(settings.renewal_year), clientId]
  );
  return rows.map((r) => ({ ...r, renewed: r.renewed_id != null }));
}

/**
 * Renueva las inscripciones indicadas. Cada una va en su propia transacción:
 * si una falla (grupo desactivado, horario que ya no existe) las demás igual se hacen.
 */
export async function renewEnrollments(settings, ids, { clientId = null } = {}) {
  if (!renewalActive(settings)) {
    const err = new Error('La renovación no está abierta.'); err.status = 409; throw err;
  }
  const today = todayIn(settings.timezone);
  const mine = (await listRenewable(settings, clientId)).filter((r) => ids.includes(r.id));
  const results = [];
  for (const r of mine) {
    if (r.renewed) { results.push({ id: r.id, label: r.label, ok: true, already: true }); continue; }
    try {
      const out = await transact(async (tx) => {
        const { rows } = await tx.query('SELECT * FROM students WHERE id = $1 FOR UPDATE', [r.student_id]);
        const selections = r.kind === 'plan' ? [r.shift || r.all_shifts_plan ? { planId: r.plan_id, shift: r.shift } : { planId: r.plan_id, groupIds: r.group_ids }] : [{ groupId: r.group_ids[0] }];
        return enrollStudent(tx, { student: rows[0], selections, settings, today, options: { renewal: true, year: Number(settings.renewal_year) } });
      });
      results.push({ id: r.id, label: r.label, ok: true, status: out[0].status });
    } catch (err) {
      if (!(err && typeof err.status === 'number' && err.status < 500)) throw err;
      results.push({ id: r.id, label: r.label, ok: false, error: err.message });
    }
  }
  return results;
}

/** Avisa a las familias con inscripciones sin renovar (todas, o sólo las que faltan). */
export async function announceRenewal(settings, { onlyPending = false } = {}) {
  const items = (await listRenewable(settings)).filter((r) => !onlyPending || !r.renewed);
  const byClient = new Map();
  for (const r of items) {
    if (r.renewed) continue;
    if (!byClient.has(r.client_id)) byClient.set(r.client_id, new Set());
    byClient.get(r.client_id).add(r.first_name);
  }
  let notified = 0;
  for (const [clientId, names] of byClient) {
    const { rows } = await query('SELECT name, email, notify_email_enabled FROM clients WHERE id = $1 AND active = true', [clientId]);
    const c = rows[0];
    if (!c) continue;
    await Promise.allSettled([
      c.email && c.notify_email_enabled !== false
        ? sendRenewalOpenEmail(settings, { to: c.email, clientName: c.name.split(' ')[0], year: settings.renewal_year, students: [...names] })
        : null,
      sendPushToClient(clientId, { title: `Renovación ${settings.renewal_year} abierta`, body: `Asegurá el lugar de ${[...names].join(' y ')} para ${settings.renewal_year}.`, url: '/account/renovar', tag: 'renovacion' }),
    ]);
    notified++;
  }
  return notified;
}

export async function renewalStats(settings) {
  const items = await listRenewable(settings);
  return {
    open: renewalActive(settings),
    year: Number(settings.enrollment_year),
    renewalYear: settings.renewal_year ? Number(settings.renewal_year) : null,
    total: items.length,
    renewed: items.filter((i) => i.renewed).length,
    pending: items.filter((i) => !i.renewed).map((i) => ({ id: i.id, student: `${i.first_name} ${i.last_name}`, label: i.label })),
  };
}
