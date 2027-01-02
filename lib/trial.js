// ============================================
// lib/trial.js — clase de prueba contra la base.
// Las reglas puras (fechas posibles, validación de datos) viven en lib/trialRules.js.
// ============================================
import { formatSchedule, todayIn, addDays } from '@/lib/dates';
import { TrialError, cleanPerson, trialDates } from '@/lib/trialRules';
import { owesInscriptionSince } from '@/lib/fees';

export { TrialError };

const OCCUPYING = `('pending','active')`;

/** Lugares libres de un grupo en una fecha: cupo − inscriptas − pruebas ya reservadas ese día. */
async function seatsLeft(db, group, date, year) {
  const { rows: [t] } = await db.query(
    `SELECT (SELECT COUNT(*)::int FROM enrollment_groups eg JOIN enrollments e ON e.id = eg.enrollment_id
              WHERE eg.group_id = $1 AND e.status IN ${OCCUPYING} AND (e.year = $2 OR $4::boolean)) AS taken,
            (SELECT COUNT(*)::int FROM trial_classes WHERE group_id = $1 AND class_date = $3 AND status <> 'cancelled') AS trials`,
    [group.id, year, date, Boolean(group.program_starts_on)]
  );
  return group.capacity - t.taken - t.trials;
}

/** Actividades y días disponibles para reservar (sólo clases regulares con lugar ese día). */
export async function loadTrialOptions(db, settings, today, kind = 'prueba') {
  const { rows: groups } = await db.query(
    `SELECT g.id, g.label, g.days, g.start_time, g.end_time, g.capacity, g.program_id,
            p.name AS program_name, p.level_label, p.description, p.min_age, p.max_age, p.starts_on, p.ends_on,
            p.single_class_fee, p.enrollment_fee,
            p.sort_order AS p_order, t.name AS teacher_name
       FROM class_groups g JOIN programs p ON p.id = g.program_id LEFT JOIN teachers t ON t.id = p.teacher_id
      WHERE g.active AND p.active AND p.kind = 'regular' AND (p.ends_on IS NULL OR p.ends_on::date > $1::date)
        AND (p.enrollment_opens_on IS NULL OR p.enrollment_opens_on <= $1::date)
        ${kind === 'suelta' ? 'AND p.single_class_fee > 0' : ''}
      ORDER BY p.sort_order, p.id, g.sort_order, g.start_time, g.id`,
    [today]
  );
  const horizonEnd = addDays(today, 60);
  const ids = groups.map((g) => g.id);
  const { rows: taken } = ids.length ? await db.query(
    `SELECT eg.group_id, COUNT(*)::int AS n FROM enrollment_groups eg
       JOIN enrollments e ON e.id = eg.enrollment_id JOIN class_groups cg ON cg.id = eg.group_id JOIN programs p ON p.id = cg.program_id
      WHERE eg.group_id = ANY($1::int[]) AND e.status IN ${OCCUPYING} AND (e.year = $2 OR p.starts_on IS NOT NULL)
      GROUP BY eg.group_id`, [ids, settings.enrollment_year]) : { rows: [] };
  const { rows: trials } = ids.length ? await db.query(
    `SELECT group_id, class_date::text AS d, COUNT(*)::int AS n FROM trial_classes
      WHERE group_id = ANY($1::int[]) AND status <> 'cancelled' AND class_date > $2::date AND class_date <= $3::date
      GROUP BY group_id, class_date`, [ids, today, horizonEnd]) : { rows: [] };
  const takenBy = new Map(taken.map((r) => [r.group_id, r.n]));
  const trialBy = new Map(trials.map((r) => [`${r.group_id}|${r.d}`, r.n]));

  const programs = new Map();
  for (const g of groups) {
    const dates = trialDates(g, g, today)
      .map((date) => ({ date, left: g.capacity - (takenBy.get(g.id) || 0) - (trialBy.get(`${g.id}|${date}`) || 0) }))
      .filter((d) => d.left > 0)
      .map((d) => d.date);
    if (!dates.length) continue;
    if (!programs.has(g.program_id)) {
      programs.set(g.program_id, {
        id: g.program_id, name: g.program_name, level_label: g.level_label, teacher_name: g.teacher_name,
        description: g.description, min_age: g.min_age, max_age: g.max_age, groups: [],
        single_class_fee: Number(g.single_class_fee), enrollment_fee: Number(g.enrollment_fee), seasonal: Boolean(g.starts_on),
      });
    }
    programs.get(g.program_id).groups.push({ id: g.id, label: g.label, schedule: formatSchedule(g.days, g.start_time, g.end_time), dates });
  }
  return [...programs.values()];
}

/** Reserva una clase de prueba. Corre dentro de una transacción (bloquea el grupo para cuidar el cupo). */
export async function createTrial(tx, { groupId, date, input, settings, today, clientId, kind = 'prueba' }) {
  const suelta = kind === 'suelta';
  if (!suelta && !settings.trial_enabled) throw new TrialError('Por ahora no tomamos reservas de clase de prueba.', 409);
  const id = Number(groupId);
  if (!Number.isInteger(id)) throw new TrialError('Elegí una actividad y un horario.');

  const { rows: [g] } = await tx.query(
    `SELECT g.*, p.name AS program_name, p.level_label, p.kind, p.teacher_id, p.active AS program_active,
            p.min_age, p.max_age, p.starts_on AS program_starts_on, p.starts_on, p.ends_on,
            p.single_class_fee, p.enrollment_fee, p.enrollment_opens_on
       FROM class_groups g JOIN programs p ON p.id = g.program_id WHERE g.id = $1 FOR UPDATE OF g`,
    [id]
  );
  if (!g || !g.active || !g.program_active || g.kind !== 'regular') throw new TrialError(`Esa clase no está disponible para ${suelta ? 'clase suelta' : 'clase de prueba'}.`, 404);
  if (g.enrollment_opens_on && String(g.enrollment_opens_on).slice(0, 10) > today) throw new TrialError('Esa clase todavía no abrió.', 409);
  if (suelta && !(Number(g.single_class_fee) > 0)) throw new TrialError('Esa clase no se ofrece como clase suelta.', 404);
  if (!trialDates(g, g, today).includes(String(date))) throw new TrialError('Elegí uno de los días disponibles.', 400, { date: 'Día no disponible.' });

  const person = cleanPerson(input, g, date);

  const { rows: [dup] } = suelta ? { rows: [] } : await tx.query(
    `SELECT 1 FROM trial_classes WHERE program_id = $1 AND lower(email) = $2 AND status <> 'cancelled' LIMIT 1`,
    [g.program_id, person.email]
  );
  if (dup) throw new TrialError('Con este email ya reservaste una clase de prueba de esta actividad. Si necesitás cambiar el día, escribinos.', 409);

  if ((await seatsLeft(tx, g, date, settings.enrollment_year)) <= 0) throw new TrialError('Ya no quedan lugares ese día. Probá con otra fecha.', 409, { date: 'Sin lugares.' });

  const label = `${g.program_name}${g.level_label ? ` · ${g.level_label}` : ''} — ${formatSchedule(g.days, g.start_time, g.end_time)}`;
  // Clase suelta: valor de la clase + inscripción si es la primera vez o pasaron 60 días sin clases
  let amount = Number(settings.trial_price);
  let inscription = 0;
  if (suelta) {
    inscription = Number(g.program_starts_on ? 0 : g.enrollment_fee) > 0 && await owesInscriptionFor(tx, { clientId, email: person.email }, settings, today) ? Number(g.enrollment_fee) : 0;
    amount = Math.round((Number(g.single_class_fee) + inscription) * 100) / 100;
  }
  const { rows: [row] } = await tx.query(
    `INSERT INTO trial_classes (group_id, program_id, teacher_id, label, class_date, full_name, email, phone, birth_date, guardian_name, notes, client_id, amount, kind, inscription_amount)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [g.id, g.program_id, g.teacher_id, label, date, person.full_name, person.email, person.phone, person.birth_date, person.guardian_name, person.notes, clientId || null, amount, kind, inscription]
  );
  return row;
}

/**
 * Último día con actividad de una persona (su cuenta o su email): el último día del mes de su
 * última cuota (no anulada) o el día de su última clase suelta reservada. Sirve para saber si
 * debe inscripción de nuevo (nunca vino, o pasaron 60 días sin clases). La clase de prueba no
 * cuenta: ya tiene su propia regla.
 * @returns {Promise<string|null>} 'YYYY-MM-DD' o null
 */
export async function lastActivityDate(db, { clientId, email }) {
  const mail = String(email || '').trim().toLowerCase();
  const { rows: [r] } = await db.query(
    `SELECT GREATEST(
        (SELECT (to_date(MAX(f.period) || '-01', 'YYYY-MM-DD') + interval '1 month' - interval '1 day')::date
           FROM fees f JOIN students s ON s.id = f.student_id JOIN clients c ON c.id = s.client_id
          WHERE f.status <> 'cancelled' AND (c.id = $1 OR ($2 <> '' AND (lower(c.email) = $2 OR lower(s.email) = $2)))),
        (SELECT MAX(t.class_date) FROM trial_classes t
          WHERE t.kind = 'suelta' AND t.status <> 'cancelled' AND (t.client_id = $1 OR ($2 <> '' AND lower(t.email) = $2)))
     )::text AS last`,
    [clientId || null, mail]
  );
  return r?.last ? String(r.last).slice(0, 10) : null;
}

/** Día de la última clase suelta (no cancelada) de una cuenta, o null. Se busca también por el email de la cuenta. */
export async function lastSingleClassDate(db, clientId) {
  if (!clientId) return null;
  const { rows: [r] } = await db.query(
    `SELECT MAX(t.class_date)::text AS last FROM trial_classes t JOIN clients c ON c.id = $1
      WHERE t.kind = 'suelta' AND t.status <> 'cancelled' AND (t.client_id = c.id OR (c.email IS NOT NULL AND lower(t.email) = lower(c.email)))`,
    [clientId]
  );
  return r?.last ? String(r.last).slice(0, 10) : null;
}

/** ¿Debe la inscripción esta persona? (primera vez, o 60 días sin clases). */
export async function owesInscriptionFor(db, { clientId, email }, settings, today) {
  return owesInscriptionSince(await lastActivityDate(db, { clientId, email }), today, settings);
}

/** Los pendientes de pago que ya pasaron de fecha se cancelan para liberar el lugar. */
export async function expireTrials(db, today) {
  const { rowCount } = await db.query(
    `UPDATE trial_classes SET status = 'cancelled', note = COALESCE(note, 'No se pagó antes de la clase.')
      WHERE status = 'pending' AND class_date < $1::date`,
    [today]
  );
  return rowCount;
}

/**
 * Crédito de clase de prueba de una cuenta: la prueba ya paga (reciente y sin usar) se
 * descuenta de la inscripción cuando la persona decide continuar. Se busca por la cuenta
 * con la que reservó o por el mismo email (si reservó como invitada y se registró después).
 */
export async function findTrialCredit(db, clientId, today) {
  if (!clientId) return null;
  const { rows: [t] } = await db.query(
    `SELECT t.id, t.amount FROM trial_classes t JOIN clients c ON c.id = $1
      WHERE t.kind = 'prueba' AND t.status IN ('paid','attended') AND t.credit_enrollment_id IS NULL AND t.amount > 0
        AND t.class_date >= ($2::date - 120)
        AND (t.client_id = c.id OR (c.email IS NOT NULL AND lower(t.email) = lower(c.email)))
      ORDER BY t.class_date DESC, t.id DESC LIMIT 1`,
    [clientId, today]
  );
  return t ? { id: t.id, amount: Number(t.amount) } : null;
}

export async function markTrialCredit(db, trialId, enrollmentId, amount) {
  await db.query('UPDATE trial_classes SET credit_enrollment_id = $2, credit_amount = $3 WHERE id = $1', [trialId, enrollmentId, amount]);
}

export { todayIn };
