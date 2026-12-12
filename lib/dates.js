// ============================================
// lib/dates.js
// Fechas "de pared" en la zona horaria de la escuela. Todo trabaja con
// strings 'YYYY-MM-DD' / 'YYYY-MM' (igual que las columnas DATE de la base),
// para no depender de la zona del servidor — Vercel corre en UTC y a las
// 22:00 de Argentina ya es "mañana" para un Date.
// Sin dependencias ni alias de import: se prueba con `node --test`.
// ============================================

export const DEFAULT_TZ = 'America/Argentina/Buenos_Aires';

export const DAY_NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** 'YYYY-MM-DD' de hoy en la zona de la escuela. */
export function todayIn(tz = DEFAULT_TZ, now = new Date()) {
  return now.toLocaleDateString('en-CA', { timeZone: tz });
}

export const periodOf = (dateStr) => dateStr.slice(0, 7);

export function parseDate(dateStr) {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatDateISO(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr, n) {
  const d = parseDate(dateStr);
  d.setUTCDate(d.getUTCDate() + n);
  return formatDateISO(d);
}

/** Días entre dos fechas ('b' - 'a'). */
export function diffDays(a, b) {
  return Math.round((parseDate(b) - parseDate(a)) / 86400000);
}

/** Último día del mes de una fecha 'YYYY-MM-DD'. */
export function endOfMonth(dateStr) {
  const [y, m] = dateStr.slice(0, 10).split('-').map(Number);
  return formatDateISO(new Date(Date.UTC(y, m, 0)));
}

export function addMonths(period, n) {
  const [y, m] = period.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Fecha de vencimiento de un período: día `dueDay` de ese mes. */
export function dueDateOf(period, dueDay) {
  return `${period}-${String(dueDay).padStart(2, '0')}`;
}

export function monthLabel(period) {
  const [y, m] = period.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function capitalize(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** '2026-03-10' → '10/03/2026' */
export function formatDateAR(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = String(dateStr).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** Edad cumplida a la fecha `today`. */
export function ageOn(birthDate, today) {
  const [by, bm, bd] = birthDate.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = today.slice(0, 10).split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

const hhmm = (t) => String(t).slice(0, 5);

/** [1,3] → 'lunes y miércoles' */
export function joinDays(days, names = DAY_NAMES) {
  const list = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => names[d]);
  if (list.length <= 1) return list[0] || '';
  return `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;
}

/** 'Lunes y miércoles de 18:30 a 19:30 hs' */
export function formatSchedule(days, start, end) {
  return capitalize(`${joinDays(days)} de ${hhmm(start)} a ${hhmm(end)} hs`);
}

/** 'Lun y Mié 18:30–19:30' (corto, para etiquetas) */
export function formatScheduleShort(days, start, end) {
  return `${joinDays(days, DAY_SHORT)} ${hhmm(start)}–${hhmm(end)}`;
}

const toMinutes = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + m;
};

/** ¿Dos grupos se pisan (comparten un día y los horarios se superponen)? */
export function groupsOverlap(a, b) {
  const sharedDay = a.days.some((d) => b.days.includes(d));
  if (!sharedDay) return false;
  return toMinutes(a.start_time) < toMinutes(b.end_time) && toMinutes(b.start_time) < toMinutes(a.end_time);
}
