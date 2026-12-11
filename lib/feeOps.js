// ============================================
// lib/feeOps.js — operaciones de cuotas contra la base.
// Las reglas de importes y fechas viven en lib/fees.js (puro, con tests).
// Todas reciben `db` = cliente pg (dentro de una transacción) o { query }.
// ============================================
import { feeStatusOn, initialDueDate, isBillingMonth, surchargeFor } from '@/lib/fees';
import { periodOf, todayIn } from '@/lib/dates';

export class FeeError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** Crea la cuota del período para UNA inscripción activa (si corresponde). */
export async function createFeeFor(db, enrollment, settings, today) {
  const period = periodOf(today);
  if (!isBillingMonth(period, settings)) return null;
  if (Number(enrollment.year) !== Number(period.slice(0, 4))) return null;
  const due = initialDueDate({ period, dueDay: settings.fee_due_day, today, graceDays: settings.new_enrollment_grace_days });
  const { rows } = await db.query(
    `INSERT INTO fees (enrollment_id, student_id, teacher_id, period, description, amount, due_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (enrollment_id, period) DO NOTHING
     RETURNING *`,
    [enrollment.id, enrollment.student_id, enrollment.teacher_id, period, enrollment.label, enrollment.monthly_fee, due]
  );
  return rows[0] || null;
}

/** Genera las cuotas del período para TODAS las inscripciones activas. Idempotente. */
export async function ensureMonthlyFees(db, settings, today) {
  const period = periodOf(today);
  if (!isBillingMonth(period, settings)) return 0;
  const due = initialDueDate({ period, dueDay: settings.fee_due_day, today, graceDays: settings.new_enrollment_grace_days });
  const { rowCount } = await db.query(
    `INSERT INTO fees (enrollment_id, student_id, teacher_id, period, description, amount, due_date)
     SELECT e.id, e.student_id, e.teacher_id, $1, e.label, e.monthly_fee, $2
       FROM enrollments e
      WHERE e.status = 'active' AND e.year = $3
     ON CONFLICT (enrollment_id, period) DO NOTHING`,
    [period, due, Number(period.slice(0, 4))]
  );
  return rowCount;
}

async function lockFee(db, feeId) {
  const { rows } = await db.query('SELECT * FROM fees WHERE id = $1 FOR UPDATE', [feeId]);
  if (!rows[0]) throw new FeeError('No encontramos esa cuota.', 404);
  return rows[0];
}

/**
 * La alumna informa una transferencia (con comprobante). Pasa a "en revisión"
 * y el recargo —si corresponde— queda fijado por la fecha de HOY.
 */
export async function submitTransfer(db, feeId, { proofFileId, settings, today, note }) {
  const fee = await lockFee(db, feeId);
  if (fee.status !== 'pending') throw new FeeError('Esta cuota ya no está pendiente de pago.');
  const st = feeStatusOn(fee, settings, today);
  const { rows } = await db.query(
    `UPDATE fees SET status = 'review', surcharge = $2, submitted_at = now(), proof_file_id = $3,
            paid_method = 'transferencia', note = COALESCE($4, note)
      WHERE id = $1 RETURNING *`,
    [feeId, st.surcharge, proofFileId, note || null]
  );
  return rows[0];
}

/**
 * Marca la cuota como pagada.
 *  · applySurcharge: true/false para forzar; undefined = según las reglas, tomando
 *    como fecha de pago la del aviso (si estaba en revisión) o hoy.
 *  · paidAmount: importe real cobrado (ej. el que informa Mercado Pago).
 */
export async function settleFee(db, feeId, { method, settings, today, applySurcharge, paidAmount, note, mpPaymentId }) {
  const fee = await lockFee(db, feeId);
  if (fee.status === 'paid') return { fee, already: true };
  if (fee.status === 'cancelled') throw new FeeError('La cuota está cancelada (la inscripción se dio de baja).');

  const amount = Number(fee.amount);
  let surcharge;
  if (paidAmount != null) surcharge = Math.max(0, Math.round((Number(paidAmount) - amount) * 100) / 100);
  else if (applySurcharge === true) surcharge = surchargeFor(amount, settings);
  else if (applySurcharge === false) surcharge = 0;
  else if (fee.status === 'review') surcharge = Number(fee.surcharge || 0); // fijado al informar el pago
  else surcharge = feeStatusOn({ ...fee, status: 'pending' }, settings, today).surcharge;

  const total = paidAmount != null ? Number(paidAmount) : Math.round((amount + surcharge) * 100) / 100;
  const { rows } = await db.query(
    `UPDATE fees SET status = 'paid', surcharge = $2, paid_amount = $3, paid_at = now(),
            paid_method = $4, mp_payment_id = COALESCE($5, mp_payment_id), note = COALESCE($6, note)
      WHERE id = $1 RETURNING *`,
    [feeId, surcharge, total, method || 'efectivo', mpPaymentId || null, note || null]
  );
  return { fee: rows[0], already: false };
}

/** La escuela rechaza el comprobante: vuelve a "pendiente" con un motivo. */
export async function rejectTransfer(db, feeId, note) {
  const fee = await lockFee(db, feeId);
  if (fee.status !== 'review') throw new FeeError('Esa cuota no está en revisión.');
  const { rows } = await db.query(
    `UPDATE fees SET status = 'pending', surcharge = 0, submitted_at = NULL, paid_method = NULL, note = $2
      WHERE id = $1 RETURNING *`,
    [feeId, note || 'Comprobante rechazado']
  );
  return rows[0];
}

export async function waiveFee(db, feeId, note) {
  const fee = await lockFee(db, feeId);
  if (fee.status === 'paid') throw new FeeError('La cuota ya está pagada.');
  const { rows } = await db.query(
    `UPDATE fees SET status = 'waived', surcharge = 0, note = COALESCE($2, note) WHERE id = $1 RETURNING *`,
    [feeId, note || null]
  );
  return rows[0];
}

/** Ajuste manual (importe / vencimiento / nota) sobre una cuota no pagada. */
export async function editFee(db, feeId, { amount, due_date, note }) {
  const fee = await lockFee(db, feeId);
  if (fee.status === 'paid') throw new FeeError('La cuota ya está pagada; no se puede editar.');
  const { rows } = await db.query(
    `UPDATE fees SET amount = COALESCE($2, amount), due_date = COALESCE($3, due_date), note = COALESCE($4, note)
      WHERE id = $1 RETURNING *`,
    [feeId, amount ?? null, due_date ?? null, note ?? null]
  );
  return rows[0];
}

export const reopenFee = async (db, feeId) => {
  const fee = await lockFee(db, feeId);
  if (!['waived', 'paid'].includes(fee.status)) throw new FeeError('Sólo se puede reabrir una cuota pagada o condonada.');
  const { rows } = await db.query(
    `UPDATE fees SET status = 'pending', surcharge = 0, paid_amount = NULL, paid_at = NULL, paid_method = NULL,
            submitted_at = NULL, mp_payment_id = NULL WHERE id = $1 RETURNING *`,
    [feeId]
  );
  return rows[0];
};

export { todayIn };
