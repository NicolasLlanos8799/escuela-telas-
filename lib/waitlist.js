// ============================================
// lib/waitlist.js — lista de espera de los grupos completos.
//
//  · La familia se anota cuando el grupo está lleno (sólo clases regulares).
//  · Cuando se libera un lugar (baja, rechazo, más cupo, oferta vencida) se
//    OFRECE a la primera de la fila y queda RESERVADO por `waitlist_hold_hours`
//    horas: el resto ve el grupo como completo y no puede saltearla.
//  · Si no se inscribe a tiempo la oferta vence y pasa a la siguiente.
//
// `processWaitlists` es idempotente: se llama después de cada evento que libera
// cupo y también desde el cron diario, que además vence las ofertas.
// ============================================
import { query, transact } from '@/lib/db';
import { ageOn, formatSchedule } from '@/lib/dates';
import { sendWaitlistOfferEmail } from '@/lib/emails';
import { sendPushToClient } from '@/lib/clientPush';
import { EnrollError } from '@/lib/enroll';

const OCCUPYING = `('pending','active')`;

async function counts(db, groupId, year, excludeStudentId = 0) {
  const { rows } = await db.query(
    `SELECT
       (SELECT COUNT(*)::int FROM enrollment_groups eg JOIN enrollments e ON e.id = eg.enrollment_id
         WHERE eg.group_id = $1 AND (e.year = $2 OR EXISTS (SELECT 1 FROM class_groups cg JOIN programs cp ON cp.id = cg.program_id WHERE cg.id = eg.group_id AND cp.starts_on IS NOT NULL)) AND e.status IN ${OCCUPYING}) AS taken,
       (SELECT COUNT(*)::int FROM waitlist w WHERE w.group_id = $1 AND w.year = $2 AND w.student_id <> $3
           AND w.status = 'offered' AND w.offer_expires_at > now()) AS held,
       (SELECT COUNT(*)::int FROM waitlist w WHERE w.group_id = $1 AND w.year = $2 AND w.student_id <> $3
           AND w.status = 'waiting') AS waiting`,
    [groupId, year, excludeStudentId]
  );
  return rows[0];
}

/** Anota a una alumna en la fila del grupo (dentro de una transacción). */
export async function joinWaitlist(tx, { student, groupId, settings, today }) {
  if (!settings.waitlist_enabled) throw new EnrollError('La lista de espera no está habilitada.', 409);
  if (!settings.enrollment_open) throw new EnrollError('Las inscripciones están cerradas por el momento.', 409);
  const year = Number(settings.enrollment_year);

  const { rows } = await tx.query(
    `SELECT g.*, p.name AS program_name, p.kind, p.min_age, p.max_age, p.active AS program_active,
            (p.enrollment_opens_on IS NULL OR p.enrollment_opens_on <= current_date) AS program_open
       FROM class_groups g JOIN programs p ON p.id = g.program_id WHERE g.id = $1 FOR UPDATE OF g`,
    [groupId]
  );
  const g = rows[0];
  if (!g || !g.active || !g.program_active) throw new EnrollError('Ese grupo no está disponible.', 404);
  if (!g.program_open) throw new EnrollError('La inscripción a esa clase todavía no abrió.', 409);
  if (g.kind !== 'regular') throw new EnrollError('La competencia no tiene lista de espera: escribile a la escuela.', 409);

  const age = ageOn(String(student.birth_date), today);
  if (g.min_age != null && age < g.min_age) throw new EnrollError(`${g.program_name} es para alumnas desde ${g.min_age} años.`);
  if (g.max_age != null && age > g.max_age) throw new EnrollError(`${g.program_name} es para alumnas hasta ${g.max_age} años.`);

  const c = await counts(tx, g.id, year, student.id);
  if (c.taken + c.held + c.waiting < g.capacity) throw new EnrollError('Todavía hay lugar en este grupo: podés inscribirte directamente.', 409);

  const { rows: already } = await tx.query(
    `SELECT 1 FROM enrollments WHERE student_id = $1 AND program_id = $2 AND year = $3 AND status IN ${OCCUPYING}`,
    [student.id, g.program_id, year]
  );
  if (already.length) throw new EnrollError('Esta alumna ya está inscripta en esa clase.', 409);

  try {
    const { rows: ins } = await tx.query(
      `INSERT INTO waitlist (group_id, student_id, year) VALUES ($1, $2, $3) RETURNING *`,
      [g.id, student.id, year]
    );
    return { ...ins[0], position: c.waiting + 1 };
  } catch (err) {
    if (err.code === '23505') throw new EnrollError('Ya está en la lista de espera de este grupo.', 409);
    throw err;
  }
}

/** La familia (o la escuela) saca a una alumna de la fila. */
export async function leaveWaitlist(id, { clientId } = {}) {
  const { rows } = await query(
    `UPDATE waitlist w SET status = 'cancelled', closed_at = now()
       FROM students s
      WHERE w.id = $1 AND s.id = w.student_id AND ($2::int IS NULL OR s.client_id = $2)
        AND w.status IN ('waiting', 'offered')
      RETURNING w.*`,
    [id, clientId ?? null]
  );
  if (!rows[0]) throw new EnrollError('No encontramos esa anotación.', 404);
  return rows[0];
}

/** Vence ofertas y ofrece los lugares libres de UN grupo. Devuelve las ofertas nuevas. */
async function promoteGroup(tx, groupId, settings) {
  const year = Number(settings.enrollment_year);
  await tx.query(
    `UPDATE waitlist SET status = 'expired', closed_at = now()
      WHERE group_id = $1 AND status = 'offered' AND offer_expires_at <= now()`,
    [groupId]
  );
  const { rows: gr } = await tx.query(
    `SELECT g.*, p.name AS program_name FROM class_groups g JOIN programs p ON p.id = g.program_id
      WHERE g.id = $1 AND g.active AND p.active FOR UPDATE OF g`,
    [groupId]
  );
  const g = gr[0];
  if (!g) return [];
  const c = await counts(tx, groupId, year);
  let free = g.capacity - c.taken - c.held;
  if (free <= 0) return [];

  const { rows: queue } = await tx.query(
    `SELECT w.id, w.student_id FROM waitlist w
      WHERE w.group_id = $1 AND w.year = $2 AND w.status = 'waiting' ORDER BY w.created_at, w.id`,
    [groupId, year]
  );
  const offers = [];
  for (const w of queue) {
    if (free <= 0) break;
    const { rows: dup } = await tx.query(
      `SELECT 1 FROM enrollments WHERE student_id = $1 AND program_id = $2 AND year = $3 AND status IN ${OCCUPYING}`,
      [w.student_id, g.program_id, year]
    );
    if (dup.length) { // ya consiguió lugar por otro lado: sale de la fila
      await tx.query(`UPDATE waitlist SET status = 'cancelled', closed_at = now() WHERE id = $1`, [w.id]);
      continue;
    }
    const { rows: up } = await tx.query(
      `UPDATE waitlist SET status = 'offered', offered_at = now(), offer_expires_at = now() + ($2::int * interval '1 hour')
        WHERE id = $1 RETURNING *`,
      [w.id, settings.waitlist_hold_hours]
    );
    offers.push({ ...up[0], program_name: g.program_name, group: g });
    free--;
  }
  return offers;
}

async function notifyOffer(settings, offer) {
  const { rows } = await query(
    `SELECT s.first_name || ' ' || s.last_name AS student_name, c.id AS client_id, c.name, c.email, c.notify_email_enabled
       FROM students s JOIN clients c ON c.id = s.client_id WHERE s.id = $1`,
    [offer.student_id]
  );
  const who = rows[0];
  if (!who) return;
  const g = offer.group;
  const label = `${offer.program_name}${g.label ? ` · ${g.label}` : ''}`;
  const schedule = formatSchedule(g.days, g.start_time, g.end_time);
  const expiresAt = new Date(offer.offer_expires_at).toLocaleString('es-AR', { timeZone: settings.timezone, dateStyle: 'full', timeStyle: 'short' });
  await Promise.allSettled([
    who.email && who.notify_email_enabled !== false
      ? sendWaitlistOfferEmail(settings, { to: who.email, clientName: who.name.split(' ')[0], studentName: who.student_name, label, schedule, expiresAt, hours: settings.waitlist_hold_hours })
      : null,
    sendPushToClient(who.client_id, { title: '¡Se liberó un lugar!', body: `${who.student_name}: ${label}. Tenés ${settings.waitlist_hold_hours} h para inscribirla.`, url: '/account/inscripcion', tag: 'espera' }),
  ]);
  await query('UPDATE waitlist SET notified_at = now() WHERE id = $1', [offer.id]);
}

/**
 * Recorre todas las filas abiertas: vence ofertas, ofrece lugares libres y avisa.
 * Nunca lanza (un fallo de aviso no puede deshacer ni frenar una baja).
 */
export async function processWaitlists(settings) {
  const stats = { offered: 0 };
  try {
    const { rows } = await query(`SELECT DISTINCT group_id FROM waitlist WHERE status IN ('waiting', 'offered')`);
    for (const { group_id } of rows) {
      const offers = await transact((tx) => promoteGroup(tx, group_id, settings));
      for (const o of offers) { await notifyOffer(settings, o); stats.offered++; }
    }
  } catch (err) {
    console.error('[waitlist] error procesando la lista de espera:', err);
  }
  return stats;
}

const WAIT_SQL = `
  SELECT w.id, w.group_id, w.student_id, w.status, w.created_at, w.offered_at, w.offer_expires_at,
         s.first_name, s.last_name, s.client_id,
         g.label AS group_label, g.days, g.start_time, g.end_time, p.name AS program_name, p.id AS program_id,
         (SELECT COUNT(*)::int FROM waitlist x WHERE x.group_id = w.group_id AND x.year = w.year AND x.status = 'waiting'
            AND (x.created_at, x.id) <= (w.created_at, w.id)) AS position
    FROM waitlist w
    JOIN students s ON s.id = w.student_id
    JOIN class_groups g ON g.id = w.group_id
    JOIN programs p ON p.id = g.program_id`;

function shape(r) {
  const expired = r.status === 'offered' && new Date(r.offer_expires_at) <= new Date();
  return {
    ...r,
    status: expired ? 'expired' : r.status,
    label: `${r.program_name}${r.group_label ? ` · ${r.group_label}` : ''}`,
    schedule: formatSchedule(r.days, r.start_time, r.end_time),
    position: r.status === 'waiting' ? r.position : null,
  };
}

export async function listWaitlistForClient(clientId) {
  const { rows } = await query(
    `${WAIT_SQL} WHERE s.client_id = $1 AND w.status IN ('waiting', 'offered') ORDER BY w.created_at`,
    [clientId]
  );
  return rows.map(shape).filter((r) => r.status !== 'expired');
}

export async function listWaitlistAdmin() {
  const { rows } = await query(
    `SELECT x.*, c.name AS client_name, c.email AS client_email, c.phone AS client_phone
       FROM (${WAIT_SQL} WHERE w.status IN ('waiting', 'offered')) x
       JOIN clients c ON c.id = x.client_id
      ORDER BY x.group_id, x.created_at, x.id`
  );
  return rows.map(shape);
}
