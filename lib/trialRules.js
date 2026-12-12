// ============================================
// lib/trialRules.js
// Reglas de la clase de prueba. Funciones puras (sin base de datos ni alias de
// import) para poder probarlas con `node --test`.
// ============================================
import { addDays, ageOn, parseDate } from './dates.js';

/** Hasta cuántos días adelante se puede reservar. */
export const TRIAL_HORIZON_DAYS = 45;

export class TrialError extends Error {
  constructor(message, status = 400, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

/**
 * Días en que se puede reservar una prueba en un grupo: los próximos días de la
 * semana en que da clase, desde mañana (hace falta tiempo para pagar antes) y,
 * si es un curso de temporada, sólo dentro de sus fechas.
 */
export function trialDates(group, program, today, horizon = TRIAL_HORIZON_DAYS) {
  const days = new Set((group?.days || []).map(Number));
  const from = program?.starts_on ? String(program.starts_on).slice(0, 10) : null;
  const to = program?.ends_on ? String(program.ends_on).slice(0, 10) : null;
  const out = [];
  for (let i = 1; i <= horizon; i++) {
    const d = addDays(today, i);
    if (!days.has(parseDate(d).getUTCDay())) continue;
    if (from && d < from) continue;
    if (to && d > to) continue;
    out.push(d);
  }
  return out;
}

const isRealDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && parseDate(s).toISOString().slice(0, 10) === s;

/**
 * Valida y limpia los datos de quien reserva.
 * @returns {{ full_name, email, phone, birth_date, guardian_name, notes, age }}
 * @throws {TrialError} con `fields` indicando qué campo está mal
 */
export function cleanPerson(input, program, classDate) {
  const fields = {};
  const full_name = String(input?.fullName ?? '').trim().replace(/\s+/g, ' ').slice(0, 150);
  if (full_name.length < 3 || !/\s/.test(full_name)) fields.fullName = 'Escribí nombre y apellido.';

  const email = String(input?.email ?? '').trim().toLowerCase().slice(0, 150);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields.email = 'Email inválido.';

  const phone = String(input?.phone ?? '').trim().slice(0, 50);
  if (phone.replace(/\D/g, '').length < 8) fields.phone = 'Escribí un teléfono con código de área.';

  const birth = String(input?.birthDate ?? '').trim();
  let age = null;
  if (!isRealDate(birth) || birth > classDate) fields.birthDate = 'Fecha de nacimiento inválida.';
  else {
    age = ageOn(birth, classDate);
    if (age > 100) fields.birthDate = 'Fecha de nacimiento inválida.';
    else if (program?.min_age != null && age < program.min_age) fields.birthDate = `Esta clase es para personas desde ${program.min_age} años.`;
    else if (program?.max_age != null && age > program.max_age) fields.birthDate = `Esta clase es para personas hasta ${program.max_age} años.`;
  }

  const guardian_name = String(input?.guardianName ?? '').trim().replace(/\s+/g, ' ').slice(0, 150);
  if (age !== null && age < 18 && guardian_name.length < 3) fields.guardianName = 'Para menores de edad hace falta el nombre de un adulto responsable.';

  const notes = String(input?.notes ?? '').trim().slice(0, 500) || null;

  if (Object.keys(fields).length) throw new TrialError('Revisá los datos marcados.', 400, fields);
  return { full_name, email, phone, birth_date: birth, guardian_name: age < 18 ? guardian_name : null, notes, age };
}
