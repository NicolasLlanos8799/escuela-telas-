// ============================================
// lib/attendance.js — cálculo del porcentaje de asistencia (puro, con tests).
// Cuentan las clases que SE DIERON (las suspendidas no entran). La falta con
// aviso ("excused") cuenta como ausencia, igual que una falta común.
// ============================================
export const ATT_STATUS = ['present', 'absent', 'excused'];

/** @param statuses lista de 'present'|'absent'|'excused' (una por clase dada) */
export function summarize(statuses) {
  const held = statuses.length;
  const present = statuses.filter((s) => s === 'present').length;
  const excused = statuses.filter((s) => s === 'excused').length;
  return { held, present, excused, absent: held - present - excused, percent: held ? Math.round((present / held) * 100) : null };
}

/** ¿Está por debajo del mínimo? Sin clases dadas todavía no se puede decir. */
export const belowMin = (percent, min) => percent !== null && percent !== undefined && percent < min;
