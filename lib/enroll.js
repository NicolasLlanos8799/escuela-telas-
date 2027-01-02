// ============================================
// lib/enroll.js — catálogo de clases, inscripción y baja.
//
// Reglas (todas verificadas dentro de la transacción, con los grupos
// bloqueados FOR UPDATE para que dos inscripciones simultáneas no superen
// el cupo):
//   · inscripciones abiertas, año vigente
//   · el grupo (y su clase) activos; edad dentro del rango de la clase si lo tiene
//   · cupo disponible
//   · la alumna no puede tener dos grupos que se pisen en día y horario
//   · competencia: se elige un PLAN y los grupos tienen que cubrir exactamente
//     sus componentes; queda "pendiente" hasta que la escuela la apruebe
// ============================================
import { formatScheduleShort, formatSchedule, groupsOverlap, ageOn, formatDateAR, endOfMonth } from '@/lib/dates';
import { createFeeFor } from '@/lib/feeOps';
import { periodOf } from '@/lib/dates';
import { owesInscriptionSince } from '@/lib/fees';
import { findTrialCredit, markTrialCredit, lastSingleClassDate } from '@/lib/trial';
import { COMPONENT_LABELS, SHIFT_LABELS } from '@/lib/competition';

export class EnrollError extends Error {
  constructor(message, status = 400, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export { COMPONENT_LABELS, SHIFT_LABELS };

/**
 * Los horarios que incluye un plan en el grupo elegido: los grupos activos de la clase
 * cuyo componente está en el plan y que son de ese color. El plan Libre (all_shifts)
 * incluye todos los horarios de ambos grupos y no ocupa cupo.
 */
async function resolvePlanGroups(tx, planId, shift) {
  const { rows: [plan] } = await tx.query(
    `SELECT cp.*, p.kind, p.active AS program_active FROM competition_plans cp JOIN programs p ON p.id = cp.program_id WHERE cp.id = $1`,
    [planId]
  );
  if (!plan || !plan.active || !plan.program_active || plan.kind !== 'competencia') throw new EnrollError('Ese plan no está disponible.', 404);
  // Año regular: hay turnos y la alumna elige uno. Pretemporada (sin turnos): el plan fija los horarios por sus componentes.
  const { rows: [{ n: shifted }] } = await tx.query(`SELECT COUNT(*)::int AS n FROM class_groups WHERE program_id = $1 AND active = true AND shift IS NOT NULL`, [plan.program_id]);
  const useShift = !plan.all_shifts && shifted > 0;
  if (useShift && !SHIFT_LABELS[shift]) throw new EnrollError(`Elegí el turno del plan ${plan.name}: Grupo 1 (turno tarde) o Grupo 2 (turno noche).`);
  const components = (plan.items || []).map((it) => it.component);
  const { rows } = await tx.query(
    `SELECT id FROM class_groups
      WHERE program_id = $1 AND active = true
        AND ($2::boolean OR ((NOT $5::boolean OR shift = $3) AND component = ANY($4::text[])))
      ORDER BY id`,
    [plan.program_id, plan.all_shifts, useShift ? shift : null, components, useShift]
  );
  if (!rows.length) throw new EnrollError(`El plan ${plan.name} todavía no tiene horarios cargados${useShift ? ` en el ${SHIFT_LABELS[shift]}` : ''}.`, 409);
  return { groupIds: rows.map((r) => r.id), shift: useShift ? shift : null, allShifts: plan.all_shifts };
}

const OCCUPYING = `('pending','active')`;

/** Programas activos con sus grupos (con cupos tomados) y planes. */
export async function loadCatalog(db, year, { includeInactive = false } = {}) {
  const act = includeInactive ? '' : 'AND p.active = true AND (p.ends_on IS NULL OR p.ends_on::date >= current_date)';
  const gAct = includeInactive ? '' : 'AND g.active = true';
  const { rows: programs } = await db.query(
    `SELECT p.*, t.name AS teacher_name,
            (p.enrollment_opens_on IS NULL OR p.enrollment_opens_on <= current_date) AS enrollment_open
       FROM programs p LEFT JOIN teachers t ON t.id = p.teacher_id
      WHERE true ${act}
      ORDER BY p.sort_order, p.id`
  );
  const { rows: groups } = await db.query(
    `SELECT g.*,
            (SELECT COUNT(*)::int FROM enrollment_groups eg
               JOIN enrollments e ON e.id = eg.enrollment_id
              WHERE eg.group_id = g.id AND e.status IN ${OCCUPYING} AND (e.year = $1 OR p.starts_on IS NOT NULL)
                AND NOT EXISTS (SELECT 1 FROM competition_plans lp WHERE lp.id = e.plan_id AND lp.all_shifts)) AS taken,
            (SELECT COUNT(*)::int FROM waitlist w
              WHERE w.group_id = g.id AND w.year = $1 AND w.status = 'offered' AND w.offer_expires_at > now()) AS held,
            (SELECT COUNT(*)::int FROM waitlist w
              WHERE w.group_id = g.id AND w.year = $1 AND w.status = 'waiting') AS waiting
       FROM class_groups g JOIN programs p ON p.id = g.program_id
      WHERE true ${gAct} ${act}
      ORDER BY g.sort_order, g.start_time, g.id`,
    [year]
  );
  const { rows: plans } = await db.query(
    `SELECT cp.* FROM competition_plans cp JOIN programs p ON p.id = cp.program_id
      WHERE true ${includeInactive ? '' : 'AND cp.active = true'} ${act}
      ORDER BY cp.sort_order, cp.id`
  );
  return programs.map((p) => ({
    ...p,
    groups: groups
      .filter((g) => g.program_id === p.id)
      .map((g) => ({
        ...g,
        monthly_fee: Number(g.monthly_fee),
        schedule: formatSchedule(g.days, g.start_time, g.end_time),
        // lugares realmente libres: descuenta los reservados por una oferta de la
        // lista de espera y a quienes esperan primero
        left: Math.max(0, g.capacity - g.taken - g.held - g.waiting),
        full: g.taken + g.held + g.waiting >= g.capacity,
      })),
    plans: plans.filter((pl) => pl.program_id === p.id).map((pl) => ({ ...pl, monthly_fee: Number(pl.monthly_fee) })),
  }));
}

const groupName = (g, programName) => `${programName}${g.label ? ` · ${g.label}` : ''}`;

/**
 * Inscribe a una alumna en las selecciones elegidas.
 * @param tx   cliente pg dentro de BEGIN…COMMIT
 * @param selections  [{ groupId } | { planId, shift }]  (shift: 'violeta' | 'naranja'; el plan Libre no lo necesita)
 * @param options.admin        la carga la escuela: ignora "inscripciones cerradas"
 * @param options.force        la escuela puede pasarse del cupo y de la edad
 * @param options.autoApprove  competencia entra directo como activa (sin aprobación)
 * @param options.renewal      renovación anual: no requiere inscripciones abiertas
 * @param options.year         año de la inscripción (por defecto el vigente)
 * @returns {Promise<Array>} inscripciones creadas
 */
export async function enrollStudent(tx, { student, selections, settings, today, options = {} }) {
  const { admin = false, force = false, autoApprove = false, renewal = false } = options;
  if (!admin && !renewal && !settings.enrollment_open) throw new EnrollError('Las inscripciones están cerradas por el momento.', 409);
  if (!Array.isArray(selections) || selections.length === 0) throw new EnrollError('Elegí al menos una clase.');

  const year = Number(options.year ?? settings.enrollment_year);
  // La inscripción de cada clase abre en su fecha (ej. el año regular en marzo). La escuela y las renovaciones no esperan.
  const assertOpen = (opensOn, name) => {
    if (admin || renewal || !opensOn || String(opensOn).slice(0, 10) <= today) return;
    throw new EnrollError(`La inscripción a ${name} abre el ${formatDateAR(String(opensOn).slice(0, 10))}.`, 409);
  };
  const age = ageOn(String(student.birth_date), today);

  // 1) Normalizar y juntar todos los grupos pedidos
  const wanted = [];
  for (const s of selections) {
    if (s.planId != null) {
      const planId = Number(s.planId);
      if (!Number.isInteger(planId)) throw new EnrollError('Selección de plan inválida.');
      if (Array.isArray(s.groupIds) && s.groupIds.length && !s.shift) {
        // forma anterior (grupo por grupo): se valida más abajo contra los componentes del plan
        const ids = s.groupIds.map(Number);
        if (ids.some((n) => !Number.isInteger(n))) throw new EnrollError('Selección de plan inválida.');
        wanted.push({ plan: true, planId, groupIds: ids, legacy: true });
      } else {
        const r = await resolvePlanGroups(tx, planId, s.shift);
        wanted.push({ plan: true, planId, groupIds: r.groupIds, shift: r.shift, allShifts: r.allShifts });
      }
    } else {
      const id = Number(s.groupId);
      if (!Number.isInteger(id)) throw new EnrollError('Selección de grupo inválida.');
      wanted.push({ plan: false, groupId: id });
    }
  }
  const allGroupIds = wanted.flatMap((w) => (w.plan ? w.groupIds : [w.groupId]));
  if (new Set(allGroupIds).size !== allGroupIds.length) throw new EnrollError('Elegiste el mismo grupo más de una vez.');

  // 2) Bloquear grupos pedidos + traer datos de su clase
  const { rows: groupRows } = await tx.query(
    `SELECT g.*, p.name AS program_name, p.kind, p.teacher_id, p.min_age, p.max_age, p.active AS program_active, p.enrollment_fee AS program_enrollment_fee, p.starts_on AS program_starts_on, p.enrollment_opens_on
       FROM class_groups g JOIN programs p ON p.id = g.program_id
      WHERE g.id = ANY($1::int[])
      ORDER BY g.id
      FOR UPDATE OF g`,
    [allGroupIds]
  );
  const byId = new Map(groupRows.map((g) => [g.id, g]));
  if (groupRows.length !== allGroupIds.length) throw new EnrollError('Alguno de los grupos elegidos ya no existe.', 404);

  const { rows: takenRows } = await tx.query(
    `SELECT eg.group_id, COUNT(*)::int AS n
       FROM enrollment_groups eg JOIN enrollments e ON e.id = eg.enrollment_id
       JOIN class_groups cg ON cg.id = eg.group_id JOIN programs cp ON cp.id = cg.program_id
      WHERE eg.group_id = ANY($1::int[]) AND e.status IN ${OCCUPYING} AND (e.year = $2 OR cp.starts_on IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM competition_plans lp WHERE lp.id = e.plan_id AND lp.all_shifts)
      GROUP BY eg.group_id`,
    [allGroupIds, year]
  );
  const taken = new Map(takenRows.map((r) => [r.group_id, r.n]));

  // Lista de espera: una oferta vigente RESERVA el lugar para quien la recibió, y
  // quienes esperan antes que vos tienen prioridad sobre los lugares que queden.
  const { rows: queueRows } = await tx.query(
    `SELECT group_id,
            COUNT(*) FILTER (WHERE status = 'offered' AND offer_expires_at > now() AND student_id <> $3)::int AS held,
            COUNT(*) FILTER (WHERE status = 'waiting' AND student_id <> $3)::int AS waiting,
            COALESCE(BOOL_OR(status = 'offered' AND offer_expires_at > now() AND student_id = $3), false) AS own_offer
       FROM waitlist
      WHERE group_id = ANY($1::int[]) AND year = $2 AND status IN ('waiting', 'offered')
      GROUP BY group_id`,
    [allGroupIds, year, student.id]
  );
  const queue = new Map(queueRows.map((r) => [r.group_id, r]));

  // el plan Libre no ocupa cupo: sus grupos sólo se controlan si otra selección los pide
  const exempt = new Set(wanted.filter((w) => w.plan && w.allShifts).flatMap((w) => w.groupIds));
  for (const w of wanted) if (!w.plan || !w.allShifts) for (const id of (w.plan ? w.groupIds : [w.groupId])) exempt.delete(id);
  for (const g of groupRows) {
    if (!g.active || !g.program_active) throw new EnrollError(`${groupName(g, g.program_name)} no está disponible.`, 409);
    assertOpen(g.enrollment_opens_on, g.program_name);
    const q = queue.get(g.id) || { held: 0, waiting: 0, own_offer: false };
    // Con una oferta vigente propia el lugar es tuyo: tenés prioridad sobre quienes esperan.
    const ahead = q.own_offer ? 0 : q.waiting;
    if (!force && !exempt.has(g.id) && (taken.get(g.id) || 0) + q.held + ahead >= g.capacity) {
      throw new EnrollError(`${groupName(g, g.program_name)} ya completó su cupo.`, 409);
    }
  }

  // 3) Superposición con lo que ya tiene y entre lo nuevo
  const { rows: current } = await tx.query(
    `SELECT g.*, p.name AS program_name FROM enrollment_groups eg
       JOIN enrollments e ON e.id = eg.enrollment_id
       JOIN class_groups g ON g.id = eg.group_id
       JOIN programs p ON p.id = g.program_id
      WHERE e.student_id = $1 AND e.year = $2 AND e.status IN ${OCCUPYING}`,
    [student.id, year]
  );
  const pool = [...current, ...groupRows];
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      if (pool[i].id !== pool[j].id && groupsOverlap(pool[i], pool[j])) {
        throw new EnrollError(
          `Los horarios coinciden: ${groupName(pool[i], pool[i].program_name)} (${formatScheduleShort(pool[i].days, pool[i].start_time, pool[i].end_time)}) y ` +
            `${groupName(pool[j], pool[j].program_name)} (${formatScheduleShort(pool[j].days, pool[j].start_time, pool[j].end_time)}).`,
          409
        );
      }
    }
  }

  // Inscripción (pago único): la pagan las alumnas nuevas y las que dejaron de tomar
  // clases 60 días o más; quien sigue cursando (y renueva) no la vuelve a pagar. Se
  // decide una vez, antes de crear las cuotas, y viaja en la primera cuota. Los cursos
  // de temporada (verano) conservan su propia inscripción.
  const { rows: [last] } = await tx.query(
    `SELECT MAX(period) AS last FROM fees WHERE student_id = $1 AND status <> 'cancelled'`,
    [student.id]
  );
  // Una clase suelta reciente también cuenta como "venir a la escuela": no se vuelve a cobrar inscripción.
  // Se cobra de nuevo pasados 60 días sin clases (sin contar los meses de receso).
  const lastSingle = await lastSingleClassDate(tx, student.client_id);
  const lastFeeDay = last?.last ? endOfMonth(`${String(last.last).slice(0, 7)}-01`) : null;
  const lastActive = [lastFeeDay, lastSingle].filter(Boolean).sort().pop() || null;
  const studentOwesInscription = owesInscriptionSince(lastActive, today, settings);
  let inscriptionCharged = false;
  // Si hizo una clase de prueba paga, se le descuenta de la primera inscripción que pague.
  let trialCredit = await findTrialCredit(tx, student.client_id, today);

  // 4) Crear cada inscripción
  const created = [];
  for (const w of wanted) {
    let program, fee, label, status, planId = null, groupIds, teacherId;

    if (w.plan) {
      const { rows } = await tx.query(
        `SELECT cp.*, p.name AS program_name, p.teacher_id, p.kind, p.active AS program_active, p.min_age, p.max_age, p.enrollment_fee AS program_enrollment_fee, p.starts_on AS program_starts_on, p.enrollment_opens_on
           FROM competition_plans cp JOIN programs p ON p.id = cp.program_id WHERE cp.id = $1`,
        [w.planId]
      );
      const plan = rows[0];
      if (!plan || !plan.active || !plan.program_active || plan.kind !== 'competencia') throw new EnrollError('Ese plan no está disponible.', 404);
      assertOpen(plan.enrollment_opens_on, plan.program_name);

      const chosen = w.groupIds.map((id) => byId.get(id));
      if (chosen.some((g) => g.program_id !== plan.program_id)) throw new EnrollError('Los grupos elegidos no pertenecen al plan.');
      if (w.legacy) {
        // forma anterior: los grupos tienen que cubrir exactamente los componentes del plan
        const need = Object.fromEntries((plan.items || []).map((it) => [it.component, Number(it.count)]));
        const have = {};
        for (const g of chosen) have[g.component] = (have[g.component] || 0) + 1;
        for (const comp of new Set([...Object.keys(need), ...Object.keys(have)])) {
          if ((need[comp] || 0) !== (have[comp] || 0)) {
            throw new EnrollError(`El ${plan.name} incluye ${need[comp] || 0} grupo(s) de "${COMPONENT_LABELS[comp] || comp}" y elegiste ${have[comp] || 0}.`);
          }
        }
        const shifts = new Set(chosen.map((g) => g.shift).filter(Boolean));
        if (shifts.size === 1) w.shift = [...shifts][0];
      }
      program = plan;
      fee = Number(plan.monthly_fee);
      label = `${plan.program_name} · ${plan.name}${w.shift ? ` · ${SHIFT_LABELS[w.shift]}` : ''}`;
      status = autoApprove ? 'active' : 'pending'; // competencia: la aprueba la escuela (salvo carga manual)
      planId = plan.id;
      groupIds = w.groupIds;
      teacherId = plan.teacher_id;
    } else {
      const g = byId.get(w.groupId);
      if (g.kind !== 'regular') throw new EnrollError('Para competencia tenés que elegir un plan.');
      program = { id: g.program_id, min_age: g.min_age, max_age: g.max_age, program_name: g.program_name };
      fee = Number(g.monthly_fee);
      label = `${groupName(g, g.program_name)} — ${formatScheduleShort(g.days, g.start_time, g.end_time)}`;
      status = 'active';
      groupIds = [g.id];
      teacherId = g.teacher_id;
    }

    if (!force && program.min_age != null && age < program.min_age) throw new EnrollError(`${program.program_name || program.name} es para alumnas desde ${program.min_age} años.`);
    if (!force && program.max_age != null && age > program.max_age) throw new EnrollError(`${program.program_name || program.name} es para alumnas hasta ${program.max_age} años.`);

    const source = w.plan ? program : byId.get(w.groupId);
    let inscription = Number(source.program_enrollment_fee || 0);
    if (!source.program_starts_on) {
      // clase de todo el año: sólo una inscripción por alumna, y sólo si es nueva o volvió
      if (!studentOwesInscription || inscriptionCharged) inscription = 0;
      else if (inscription > 0) inscriptionCharged = true;
    }

    let creditUsed = 0;
    if (inscription > 0 && trialCredit) {
      creditUsed = Math.min(inscription, trialCredit.amount);
      inscription = Math.round((inscription - creditUsed) * 100) / 100;
    }

    let enrollment;
    try {
      const { rows } = await tx.query(
        `INSERT INTO enrollments (student_id, year, kind, program_id, plan_id, teacher_id, label, monthly_fee, status, approved_at, enrollment_fee, shift)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
        [student.id, year, w.plan ? 'plan' : 'group', w.plan ? program.program_id : program.id, planId, teacherId, label, fee, status, status === 'active' ? new Date() : null, inscription, w.plan ? w.shift || null : null]
      );
      enrollment = rows[0];
    } catch (err) {
      if (err.code === '23505') throw new EnrollError('Esta alumna ya está inscripta en esa clase.', 409);
      throw err;
    }
    for (const gid of groupIds) {
      await tx.query('INSERT INTO enrollment_groups (enrollment_id, group_id) VALUES ($1, $2)', [enrollment.id, gid]);
    }
    if (creditUsed > 0) { await markTrialCredit(tx, trialCredit.id, enrollment.id, creditUsed); trialCredit = null; }
    if (status === 'active') await createFeeFor(tx, enrollment, settings, today);
    created.push(enrollment);
  }

  // Si estaba en lista de espera de esa clase, la fila se cierra: en el grupo que
  // tomó queda "inscripta" y en los demás grupos de la misma clase, cancelada.
  const programIds = [...new Set(created.map((e) => e.program_id))];
  await tx.query(
    `UPDATE waitlist w
        SET status = CASE WHEN w.group_id = ANY($3::int[]) THEN 'enrolled' ELSE 'cancelled' END, closed_at = now()
       FROM class_groups g
      WHERE g.id = w.group_id AND w.student_id = $1 AND w.year = $2 AND w.status IN ('waiting', 'offered')
        AND g.program_id = ANY($4::int[])`,
    [student.id, year, allGroupIds, programIds]
  );
  return created;
}

/** La escuela aprueba una inscripción pendiente (competencia). */
export async function approveEnrollment(tx, enrollmentId, settings, today) {
  const { rows } = await tx.query('SELECT * FROM enrollments WHERE id = $1 FOR UPDATE', [enrollmentId]);
  const e = rows[0];
  if (!e) throw new EnrollError('Inscripción no encontrada.', 404);
  if (e.status !== 'pending') throw new EnrollError('Esa inscripción no está pendiente de aprobación.', 409);
  const { rows: up } = await tx.query(
    `UPDATE enrollments SET status = 'active', approved_at = now() WHERE id = $1 RETURNING *`,
    [enrollmentId]
  );
  await createFeeFor(tx, up[0], settings, today);
  return up[0];
}

/** Rechaza una inscripción pendiente: libera el cupo. */
export async function rejectEnrollment(tx, enrollmentId, reason) {
  const { rows } = await tx.query('SELECT * FROM enrollments WHERE id = $1 FOR UPDATE', [enrollmentId]);
  const e = rows[0];
  if (!e) throw new EnrollError('Inscripción no encontrada.', 404);
  if (e.status !== 'pending') throw new EnrollError('Esa inscripción no está pendiente.', 409);
  const { rows: up } = await tx.query(
    `UPDATE enrollments SET status = 'rejected', baja_at = now(), baja_reason = $2, baja_by = 'admin' WHERE id = $1 RETURNING *`,
    [enrollmentId, reason || null]
  );
  return up[0];
}

/**
 * Baja de una inscripción. Libera el cupo y deja de generar cuotas.
 * Las cuotas de meses POSTERIORES al actual que sigan impagas se cancelan;
 * la del mes en curso se mantiene (la escuela puede dejarla sin cargo desde el panel).
 * @param by 'client' | 'admin'
 */
export async function cancelEnrollment(tx, enrollmentId, { by, reason, today, clientId }) {
  const { rows } = await tx.query(
    `SELECT e.*, s.client_id FROM enrollments e JOIN students s ON s.id = e.student_id
      WHERE e.id = $1 FOR UPDATE OF e`,
    [enrollmentId]
  );
  const e = rows[0];
  if (!e || (clientId != null && e.client_id !== clientId)) throw new EnrollError('Inscripción no encontrada.', 404);
  if (!['active', 'pending'].includes(e.status)) throw new EnrollError('Esa inscripción ya está dada de baja.', 409);

  const { rows: up } = await tx.query(
    `UPDATE enrollments SET status = 'baja', baja_at = now(), baja_reason = $2, baja_by = $3 WHERE id = $1 RETURNING *`,
    [enrollmentId, reason || null, by]
  );
  const { rowCount } = await tx.query(
    `UPDATE fees SET status = 'cancelled', note = 'Baja de la inscripción'
      WHERE enrollment_id = $1 AND status = 'pending' AND period > $2`,
    [enrollmentId, periodOf(today)]
  );
  return { enrollment: up[0], cancelledFees: rowCount };
}
