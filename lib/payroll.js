// ============================================
// lib/payroll.js
// Cuánto le corresponde a una profe. Funciones puras (se prueban con `node --test`).
//
//  · Cuota: un porcentaje fijo (`commission_percent`), que opcionalmente sube por
//    tramos según cuántas alumnas con cuota paga tuvo en el mes:
//    [{ min: 16, percent: 60 }] → con 16 alumnas o más cobra el 60 % de la cuota.
//  · Inscripción: otro porcentaje (`inscription_percent`; sin cargar = 0, la
//    inscripción queda para la escuela).
//  · La base de la cuota es su valor, sin recargos por mora ni la inscripción.
// ============================================

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Tramos válidos, ordenados de menor a mayor cantidad de alumnas. */
export function cleanTiers(raw) {
  const list = Array.isArray(raw) ? raw : [];
  return list
    .map((t) => ({ min: Number(t?.min), percent: Number(t?.percent) }))
    .filter((t) => Number.isInteger(t.min) && t.min >= 1 && Number.isFinite(t.percent) && t.percent >= 0 && t.percent <= 100)
    .sort((a, b) => a.min - b.min);
}

/**
 * Porcentaje de la cuota que le toca con `students` alumnas pagas.
 * @returns {number|null} null si no tiene porcentaje cargado ni tramo que aplique
 */
export function cuotaPercentFor(teacher, students) {
  let pct = teacher?.commission_percent == null ? null : Number(teacher.commission_percent);
  for (const t of cleanTiers(teacher?.commission_tiers)) {
    if (Number(students) >= t.min) pct = t.percent;
  }
  return pct;
}

export function inscriptionPercentOf(teacher) {
  return teacher?.inscription_percent == null ? 0 : Number(teacher.inscription_percent);
}

/**
 * @param collected  { fee, inscription } lo cobrado (pagas confirmadas) en el período
 * @param students   alumnas con cuota paga en el período
 * @returns {{ percent, inscriptionPercent, fee, inscription, total }}  importes null si falta el % de la cuota
 */
export function owedTo(teacher, collected, students) {
  const percent = cuotaPercentFor(teacher, students);
  const inscriptionPercent = inscriptionPercentOf(teacher);
  const inscription = round2((Number(collected.inscription) * inscriptionPercent) / 100);
  if (percent === null) return { percent, inscriptionPercent, fee: null, inscription, total: null };
  const fee = round2((Number(collected.fee) * percent) / 100);
  return { percent, inscriptionPercent, fee, inscription, total: round2(fee + inscription) };
}
