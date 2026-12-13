// ============================================
// lib/feeJobs.js — tarea diaria de cuotas (la llama el cron de Vercel).
//
//  1. Genera las cuotas del mes para las inscripciones activas (idempotente).
//  2. Avisa a las familias (email + push):
//       · día 1                    → "ya podés abonar" (si está activado)
//       · día del vencimiento (10) → "hoy es el último día"
//       · después del vencimiento  → "vencida, se aplica recargo" (una vez)
//  3. Una vez por mes, apenas vence, le manda a la dueña el resumen de las
//     cuotas impagas por profe.
//
// Cada aviso deja marca en la cuota (reminder_*_at), así que correr el cron
// dos veces el mismo día no duplica nada, y si un envío falla se reintenta
// en la segunda corrida.
// ============================================
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf, addDays, dueDateOf, monthLabel } from '@/lib/dates';
import { feeStatusOn } from '@/lib/fees';
import { ensureMonthlyFees } from '@/lib/feeOps';
import { sendFeeReminderEmail } from '@/lib/emails';
import { sendPushToClients } from '@/lib/clientPush';
import { notifyOwner } from '@/lib/notify';
import { formatMoney } from '@/lib/money';
import { processWaitlists } from '@/lib/waitlist';
import { expireTrials } from '@/lib/trial';
import { sendDocsReminders } from '@/lib/docsReminders';

const COLUMN = { open: 'reminder_open_at', last: 'reminder_last_at', overdue: 'reminder_overdue_at' };

const PUSH_COPY = {
  open: (n) => ({ title: 'Ya podés abonar la cuota', body: n > 1 ? `Hay ${n} cuotas disponibles este mes.` : 'La cuota del mes ya está disponible.' }),
  last: (n) => ({ title: '⏰ Hoy vence la cuota', body: n > 1 ? `Hoy vencen ${n} cuotas. Pagá hoy y evitá el recargo.` : 'Hoy es el último día para abonar sin recargo.' }),
  overdue: (n) => ({ title: 'Cuota vencida', body: n > 1 ? `${n} cuotas vencidas: ahora llevan recargo.` : 'La cuota venció y ahora lleva recargo.' }),
};

async function candidates(kind, { today, period }) {
  let cond;
  let params;
  if (kind === 'open') {
    cond = `f.period = $1 AND f.reminder_open_at IS NULL AND f.due_date >= $2`;
    params = [period, today];
  } else if (kind === 'last') {
    cond = `f.due_date = $1 AND f.reminder_last_at IS NULL`;
    params = [today];
  } else {
    cond = `f.due_date < $1 AND f.due_date >= $2 AND f.reminder_overdue_at IS NULL`;
    params = [today, addDays(today, -10)];
  }
  const { rows } = await query(
    `SELECT f.*, s.first_name || ' ' || s.last_name AS student_name,
            c.id AS client_id, c.email AS client_email, c.name AS client_name, c.notify_email_enabled
       FROM fees f
       JOIN students s ON s.id = f.student_id
       JOIN clients c ON c.id = s.client_id
      WHERE f.status = 'pending' AND c.active = true AND ${cond}
      ORDER BY c.id, f.id`,
    params
  );
  return rows;
}

async function sendKind(kind, ctx, settings, stats) {
  const rows = await candidates(kind, ctx);
  const byClient = new Map();
  for (const r of rows) {
    if (!byClient.has(r.client_id)) byClient.set(r.client_id, []);
    byClient.get(r.client_id).push(r);
  }

  for (const [clientId, fees] of byClient) {
    const first = fees[0];
    const items = fees.map((f) => {
      const st = feeStatusOn(f, settings, ctx.today);
      return { period: f.period, due_date: f.due_date, description: f.description, studentName: f.student_name, total: st.total, overdue: st.overdue };
    });

    let emailOk = false;
    const wantsEmail = first.notify_email_enabled !== false && first.client_email;
    if (wantsEmail) {
      const r = await sendFeeReminderEmail(settings, { to: first.client_email, clientName: first.client_name.split(' ')[0], kind, items });
      emailOk = r.ok;
      if (r.ok) stats.emails++;
    }
    const copy = PUSH_COPY[kind](items.length);
    const push = await sendPushToClients([clientId], { ...copy, url: '/account/cuotas', tag: `cuota-${kind}` });
    stats.pushes += push.sent;

    // Se marca como avisada si llegó por algún canal, o si no hay ningún canal posible.
    const noChannel = !wantsEmail && push.sent === 0 && push.failed === 0;
    if (emailOk || push.sent > 0 || noChannel) {
      await query(`UPDATE fees SET ${COLUMN[kind]} = now() WHERE id = ANY($1::int[])`, [fees.map((f) => f.id)]);
      stats[kind] += fees.length;
    }
  }
}

async function ownerDigest(settings, { today, period }, stats) {
  const due = dueDateOf(period, settings.fee_due_day);
  if (today <= due || settings.last_overdue_digest === period) return;

  const { rows } = await query(
    `SELECT COALESCE(t.name, 'Sin profe') AS teacher, COUNT(*)::int AS n, SUM(f.amount)::numeric AS total
       FROM fees f LEFT JOIN teachers t ON t.id = f.teacher_id
      WHERE f.period = $1 AND f.status = 'pending'
      GROUP BY 1 ORDER BY 1`,
    [period]
  );
  if (rows.length) {
    const count = rows.reduce((s, r) => s + r.n, 0);
    await notifyOwner(settings, {
      subject: `Cuotas impagas de ${monthLabel(period)}: ${count}`,
      title: `Cuotas sin pagar — ${monthLabel(period)}`,
      paragraphs: [`Pasó el día ${settings.fee_due_day} y quedan ${count} cuota(s) sin abonar. Desde ahora llevan recargo.`],
      rows: rows.map((r) => [r.teacher, `${r.n} cuota(s) · ${formatMoney(r.total)}`]),
      path: `/admin/cuotas?period=${period}&status=pending`,
      push: { title: `${count} cuotas sin pagar`, body: `Venció el día ${settings.fee_due_day}.`, tag: 'morosas' },
    });
    stats.ownerDigest = true;
  }
  await query('UPDATE settings SET last_overdue_digest = $1 WHERE id = 1', [period]);
}

export async function runDailyFeeJob({ now = new Date() } = {}) {
  const settings = await getSettings();
  const today = todayIn(settings.timezone, now);
  const period = periodOf(today);
  const ctx = { today, period };
  const stats = { today, generated: 0, open: 0, last: 0, overdue: 0, emails: 0, pushes: 0, ownerDigest: false, waitlistOffers: 0, trialsExpired: 0, docsReminded: 0 };

  stats.generated = await ensureMonthlyFees({ query }, settings, today);

  if (settings.notify_fee_open && today.endsWith('-01')) await sendKind('open', ctx, settings, stats);
  await sendKind('last', ctx, settings, stats);
  await sendKind('overdue', ctx, settings, stats);
  await ownerDigest(settings, ctx, stats);
  stats.trialsExpired = await expireTrials({ query }, today); // reservas de prueba que nunca se pagaron
  stats.waitlistOffers = (await processWaitlists(settings)).offered; // vence ofertas y ofrece lugares libres
  stats.docsReminded = await sendDocsReminders(settings).catch((e) => { console.error('[docs]', e.message); return 0; });
  return stats;
}
