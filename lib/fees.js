// ============================================
// lib/fees.js
// Reglas de las cuotas mensuales. Funciones puras (sin base de datos ni
// alias de import) para poder probarlas con `node --test`.
//
//  · La cuota se abona del día 1 al `fee_due_day` (10) de cada mes.
//  · Si llega ese día y sigue impaga → aviso "último día".
//  · Pasado el vencimiento se suma un recargo (porcentaje o monto fijo) que
//    sube por escalones. Con los valores por defecto:
//        día 1 al 10  → sin recargo
//        día 11 al 20 → recargo `surcharge_value` (10 %)
//        día 21 al 30 → recargo `surcharge2_value` (20 %)
//        pasado el 30 → 20 % y la alumna no puede ingresar hasta regularizar
//  · El recargo se fija cuando se paga o se informa el pago: una transferencia
//    informada a tiempo no paga recargo aunque la escuela la apruebe después.
// ============================================

import { addDays, addMonths, diffDays, dueDateOf, endOfMonth, periodOf } from './dates.js';

/** Días sin clases a partir de los cuales se vuelve a cobrar la inscripción. */
export const INSCRIPTION_GAP_DAYS = 60;

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * Recargo que corresponde a una cuota de `amount` según la configuración.
 * `tier` 1 = primer escalón (11 al 20), 2 = segundo escalón (21 al 30 y después).
 */
export function surchargeFor(amount, settings, tier = 1) {
  const value = Number(tier >= 2 ? (settings?.surcharge2_value ?? settings?.surcharge_value) : settings?.surcharge_value) || 0;
  if (value <= 0) return 0;
  return settings?.surcharge_type === 'fixed' ? round2(value) : round2((Number(amount) * value) / 100);
}

/**
 * En qué escalón de recargo cae una cuota que vence el `due` si hoy es `today`.
 * Los límites (día 20 y día 30) se miden desde el vencimiento, así que quien tiene
 * la fecha corrida por inscribirse tarde conserva los mismos plazos. En una cuota con
 * vencimiento normal nunca pasan del fin de mes (en febrero, "el 30" es el 28/29).
 * @returns {{ tier: 0|1|2, blocked: boolean }}
 */
export function lateTier(due, today, settings) {
  if (today <= due) return { tier: 0, blocked: false };
  const dueDay = Number(settings?.fee_due_day) || 10;
  const tier1Day = Number(settings?.surcharge_tier1_until_day) || 20;
  const blockDay = Number(settings?.block_after_day) || 30;
  // Sólo las cuotas con vencimiento normal se topan en fin de mes (febrero); las que
  // tienen la fecha corrida por inscribirse tarde conservan los mismos plazos.
  const normalDue = Number(due.slice(8, 10)) <= dueDay;
  const monthEnd = endOfMonth(due);
  const limit = (day) => {
    const d = addDays(due, Math.max(0, day - dueDay));
    return normalDue && d > monthEnd ? monthEnd : d;
  };
  if (today <= limit(tier1Day)) return { tier: 1, blocked: false };
  if (today <= limit(blockDay)) return { tier: 2, blocked: false };
  return { tier: 2, blocked: true };
}

/**
 * Meses seguidos sin clases entre la última cuota (`lastPeriod`) y el mes en que se
 * vuelve a inscribir (`currentPeriod`). Los meses en que la escuela no cobra
 * (por ejemplo enero y febrero) no cuentan como meses sin clases.
 */
export function monthsWithoutClasses(lastPeriod, currentPeriod, settings) {
  let n = 0;
  for (let p = addMonths(lastPeriod, 1); p < currentPeriod; p = addMonths(p, 1)) {
    if (isBillingMonth(p, settings)) n++;
  }
  return n;
}

/**
 * ¿Corresponde cobrar inscripción? Pagan las alumnas nuevas y las que dejaron de
 * tomar clases por 2 meses o más. `lastPeriod` es el período de su última cuota
 * (null si nunca tuvo una).
 */
export function owesInscription(lastPeriod, currentPeriod, settings) {
  if (!lastPeriod) return true;
  return monthsWithoutClasses(String(lastPeriod).slice(0, 7), currentPeriod, settings) >= 2;
}

/**
 * Días sin clases entre la última actividad (`lastDate`, 'YYYY-MM-DD': el último día del mes
 * de su última cuota o el día de su última clase suelta) y `today`. Sólo cuentan los días de
 * meses en que la escuela cobra: el receso (ej. enero y febrero) no suma.
 */
export function daysWithoutClasses(lastDate, today, settings) {
  let n = 0;
  for (let d = addDays(String(lastDate).slice(0, 10), 1); d < today; d = addDays(d, 1)) {
    if (isBillingMonth(periodOf(d), settings)) n++;
  }
  return n;
}

/**
 * ¿Corresponde cobrar inscripción? Pagan las personas nuevas y las que pasaron 60 días
 * sin clases (mensual o suelta). `lastDate` es su última actividad (null si nunca vino).
 */
export function owesInscriptionSince(lastDate, today, settings) {
  if (!lastDate) return true;
  return daysWithoutClasses(lastDate, today, settings) >= INSCRIPTION_GAP_DAYS;
}

/**
 * Fecha de vencimiento de una cuota que se crea hoy.
 * Normal: el día 10. Si alguien se inscribe (o la aprueban) pasado el 10, o
 * muy pegado al día 10, tiene `graceDays` días para pagar su primera cuota.
 */
export function initialDueDate({ period, dueDay, today, graceDays }) {
  const base = dueDateOf(period, dueDay);
  const withGrace = addDays(today, Math.max(0, Number(graceDays) || 0));
  return withGrace > base ? withGrace : base;
}

/**
 * Estado de cobro de una cuota a la fecha `today`.
 * @returns {{ overdue, tier, blocked, surcharge, total, daysLeft, lastDay, payable }}
 *   `total` es lo que hay que pagar HOY (o lo que se pagó / se informó).
 */
export function feeStatusOn(fee, settings, today) {
  const amount = Number(fee.amount);
  const due = String(fee.due_date).slice(0, 10);
  const settled = fee.status === 'paid';
  const reviewing = fee.status === 'review';

  if (settled) {
    const paid = fee.paid_amount != null ? Number(fee.paid_amount) : amount + Number(fee.surcharge || 0);
    return { overdue: false, tier: 0, blocked: false, surcharge: Number(fee.surcharge || 0), total: round2(paid), daysLeft: 0, lastDay: false, payable: false };
  }
  if (fee.status === 'waived' || fee.status === 'cancelled') {
    return { overdue: false, tier: 0, blocked: false, surcharge: 0, total: 0, daysLeft: 0, lastDay: false, payable: false };
  }
  if (reviewing) {
    const surcharge = Number(fee.surcharge || 0);
    return { overdue: false, tier: 0, blocked: false, surcharge, total: round2(amount + surcharge), daysLeft: 0, lastDay: false, payable: false };
  }

  // pending
  const overdue = today > due;
  const { tier, blocked } = lateTier(due, today, settings);
  const surcharge = overdue ? surchargeFor(amount, settings, tier) : 0;
  return {
    overdue,
    tier,
    blocked,
    surcharge,
    total: round2(amount + surcharge),
    daysLeft: overdue ? 0 : diffDays(today, due),
    lastDay: today === due,
    payable: true,
  };
}

/** ¿Este mes se generan cuotas? (`billing_months` de Configuración) */
export function isBillingMonth(period, settings) {
  const months = settings?.billing_months;
  if (!Array.isArray(months) || months.length === 0) return true;
  return months.includes(Number(period.slice(5, 7)));
}

export { periodOf };
