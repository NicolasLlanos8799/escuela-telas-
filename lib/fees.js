// ============================================
// lib/fees.js
// Reglas de las cuotas mensuales. Funciones puras (sin base de datos ni
// alias de import) para poder probarlas con `node --test`.
//
//  · La cuota se abona del día 1 al `fee_due_day` (10) de cada mes.
//  · Si llega ese día y sigue impaga → aviso "último día".
//  · Pasado el vencimiento se suma un recargo (porcentaje o monto fijo).
//  · El recargo se fija cuando se paga o se informa el pago: una transferencia
//    informada a tiempo no paga recargo aunque la escuela la apruebe después.
// ============================================

import { addDays, diffDays, dueDateOf, periodOf } from './dates.js';

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Recargo que corresponde a una cuota de `amount` según la configuración. */
export function surchargeFor(amount, settings) {
  const value = Number(settings?.surcharge_value) || 0;
  if (value <= 0) return 0;
  return settings?.surcharge_type === 'fixed' ? round2(value) : round2((Number(amount) * value) / 100);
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
 * @returns {{ overdue, surcharge, total, daysLeft, lastDay, payable }}
 *   `total` es lo que hay que pagar HOY (o lo que se pagó / se informó).
 */
export function feeStatusOn(fee, settings, today) {
  const amount = Number(fee.amount);
  const due = String(fee.due_date).slice(0, 10);
  const settled = fee.status === 'paid';
  const reviewing = fee.status === 'review';

  if (settled) {
    const paid = fee.paid_amount != null ? Number(fee.paid_amount) : amount + Number(fee.surcharge || 0);
    return { overdue: false, surcharge: Number(fee.surcharge || 0), total: round2(paid), daysLeft: 0, lastDay: false, payable: false };
  }
  if (fee.status === 'waived' || fee.status === 'cancelled') {
    return { overdue: false, surcharge: 0, total: 0, daysLeft: 0, lastDay: false, payable: false };
  }
  if (reviewing) {
    const surcharge = Number(fee.surcharge || 0);
    return { overdue: false, surcharge, total: round2(amount + surcharge), daysLeft: 0, lastDay: false, payable: false };
  }

  // pending
  const overdue = today > due;
  const surcharge = overdue ? surchargeFor(amount, settings) : 0;
  return {
    overdue,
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
