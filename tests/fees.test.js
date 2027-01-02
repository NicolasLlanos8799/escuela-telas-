import test from 'node:test';
import assert from 'node:assert/strict';
import { surchargeFor, initialDueDate, feeStatusOn, isBillingMonth, lateTier, monthsWithoutClasses, owesInscription, daysWithoutClasses, owesInscriptionSince } from '../lib/fees.js';
import { trialDates, cleanPerson, TrialError } from '../lib/trialRules.js';
import { cuotaPercentFor, owedTo, cleanTiers } from '../lib/payroll.js';
import { ageOn, formatSchedule, groupsOverlap, addDays, diffDays, addMonths, todayIn } from '../lib/dates.js';

const pct = { surcharge_type: 'percent', surcharge_value: 10, surcharge2_value: 20, fee_due_day: 10, surcharge_tier1_until_day: 20, block_after_day: 30 };
const fixed = { surcharge_type: 'fixed', surcharge_value: 2500, surcharge2_value: 4000 };
const fee = (o = {}) => ({ amount: 30000, due_date: '2026-03-10', status: 'pending', surcharge: 0, ...o });

test('recargo porcentual y fijo', () => {
  assert.equal(surchargeFor(30000, pct), 3000);
  assert.equal(surchargeFor(33333, pct), 3333.3);
  assert.equal(surchargeFor(30000, fixed), 2500);
  assert.equal(surchargeFor(30000, pct, 2), 6000);
  assert.equal(surchargeFor(30000, fixed, 2), 4000);
  assert.equal(surchargeFor(30000, { surcharge_type: 'percent', surcharge_value: 10 }, 2), 3000); // sin 2º escalón configurado
  assert.equal(surchargeFor(30000, { surcharge_type: 'percent', surcharge_value: 0 }), 0);
});

test('cuota impaga: sin recargo hasta el día 10 inclusive', () => {
  const s = feeStatusOn(fee(), pct, '2026-03-10');
  assert.equal(s.overdue, false);
  assert.equal(s.lastDay, true);
  assert.equal(s.total, 30000);
  assert.equal(feeStatusOn(fee(), pct, '2026-03-04').daysLeft, 6);
});

test('cuota impaga: desde el día 11 lleva recargo', () => {
  const s = feeStatusOn(fee(), pct, '2026-03-11');
  assert.equal(s.overdue, true);
  assert.equal(s.surcharge, 3000);
  assert.equal(s.total, 33000);
  assert.equal(s.lastDay, false);
});

test('transferencia informada a tiempo conserva su recargo (0) aunque se apruebe tarde', () => {
  const s = feeStatusOn(fee({ status: 'review', surcharge: 0 }), pct, '2026-03-25');
  assert.equal(s.overdue, false);
  assert.equal(s.total, 30000);
  assert.equal(s.payable, false);
});

test('cuota pagada, sin cargo y cancelada no son pagables', () => {
  assert.equal(feeStatusOn(fee({ status: 'paid', paid_amount: 33000, surcharge: 3000 }), pct, '2026-04-01').total, 33000);
  assert.equal(feeStatusOn(fee({ status: 'waived' }), pct, '2026-04-01').payable, false);
  assert.equal(feeStatusOn(fee({ status: 'cancelled' }), pct, '2026-04-01').total, 0);
});

test('vencimiento de la primera cuota de quien se inscribe tarde', () => {
  const base = { period: '2026-03', dueDay: 10, graceDays: 3 };
  assert.equal(initialDueDate({ ...base, today: '2026-03-01' }), '2026-03-10');
  assert.equal(initialDueDate({ ...base, today: '2026-03-08' }), '2026-03-11'); // pegado al 10 → 3 días
  assert.equal(initialDueDate({ ...base, today: '2026-03-20' }), '2026-03-23');
  assert.equal(initialDueDate({ ...base, today: '2026-03-30' }), '2026-04-02');
});

test('meses de facturación', () => {
  assert.equal(isBillingMonth('2026-01', { billing_months: [3, 4, 5] }), false);
  assert.equal(isBillingMonth('2026-03', { billing_months: [3, 4, 5] }), true);
  assert.equal(isBillingMonth('2026-01', {}), true);
});

test('fechas', () => {
  assert.equal(addDays('2026-03-30', 3), '2026-04-02');
  assert.equal(diffDays('2026-03-04', '2026-03-10'), 6);
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(ageOn('2015-06-15', '2026-06-14'), 10);
  assert.equal(ageOn('2015-06-15', '2026-06-15'), 11);
  // 02:00 UTC del día 11 todavía es 10 en Argentina (UTC-3)
  assert.equal(todayIn('America/Argentina/Buenos_Aires', new Date('2026-03-11T02:00:00Z')), '2026-03-10');
});

test('horarios y superposición', () => {
  assert.equal(formatSchedule([1, 3], '18:30:00', '19:30:00'), 'Lunes y miércoles de 18:30 a 19:30 hs');
  assert.equal(formatSchedule([3, 5], '18:30', '20:00'), 'Miércoles y viernes de 18:30 a 20:00 hs');
  const a = { days: [1, 3], start_time: '16:30', end_time: '18:30' };
  const b = { days: [3, 5], start_time: '18:30', end_time: '20:00' };
  assert.equal(groupsOverlap(a, b), false); // consecutivos, no se pisan
  assert.equal(groupsOverlap(a, { days: [3], start_time: '18:00', end_time: '19:00' }), true);
  assert.equal(groupsOverlap(a, { days: [2, 4], start_time: '16:30', end_time: '18:30' }), false);
});

import { validateStudent, ValidationError } from '../lib/students.js';

const okStudent = {
  first_name: 'Sofía', last_name: 'Pérez', dni: '45.123.456', birth_date: '2014-05-02',
  phone: '342 5551234', email: 'sofia@mail.com', address: 'Calle 1 123',
  emergency_name: 'Laura Pérez', emergency_phone: '342 5551234',
  guardian_name: 'Laura Pérez', guardian_dni: '28123456', guardian_phone: '3425551234',
};

test('alumna menor: exige responsable', () => {
  const ok = validateStudent(okStudent, '2026-03-01');
  assert.equal(ok.dni, '45123456');
  assert.equal(ok.age, 11);
  assert.throws(() => validateStudent({ ...okStudent, guardian_name: '' }, '2026-03-01'), (e) => e instanceof ValidationError && 'guardian_name' in e.fields);
});

test('alumna adulta: no exige responsable; valida fecha y DNI', () => {
  assert.doesNotThrow(() => validateStudent({ ...okStudent, birth_date: '1995-01-10', guardian_name: '', guardian_dni: '', guardian_phone: '' }, '2026-03-01'));
  assert.throws(() => validateStudent({ ...okStudent, dni: '123' }, '2026-03-01'), (e) => 'dni' in e.fields);
  assert.throws(() => validateStudent({ ...okStudent, birth_date: '2030-01-01' }, '2026-03-01'), (e) => 'birth_date' in e.fields);
  assert.throws(() => validateStudent({ ...okStudent, birth_date: '2014-02-31' }, '2026-03-01'), (e) => 'birth_date' in e.fields);
});

test('contacto obligatorio en autoservicio; otra persona sin DNI ni email', () => {
  const rc = { requireContact: true };
  for (const k of ['phone', 'email', 'address']) assert.throws(() => validateStudent({ ...okStudent, [k]: '' }, '2026-03-01', rc), (e) => k in e.fields);
  const other = { first_name: 'Ana', last_name: 'Gómez', birth_date: '2015-01-01', phone: '3425551234', address: 'Calle 2 45', emergency_name: 'Madre', emergency_phone: '3425551234', guardian_name: 'Madre', guardian_phone: '3425551234' };
  const r = validateStudent(other, '2026-03-01', { forOther: true, requireContact: true });
  assert.equal(r.dni, null);
  assert.throws(() => validateStudent({ ...other, address: '' }, '2026-03-01', { forOther: true, requireContact: true }), (e) => 'address' in e.fields);
});

test('recargo escalonado: 10 % del 11 al 20 y 20 % del 21 al 30', () => {
  const at = (d) => feeStatusOn(fee(), pct, `2026-03-${d}`);
  assert.deepEqual([at('10').tier, at('10').surcharge], [0, 0]);
  assert.deepEqual([at('11').tier, at('11').surcharge], [1, 3000]);
  assert.deepEqual([at('20').tier, at('20').surcharge], [1, 3000]);
  assert.deepEqual([at('21').tier, at('21').surcharge], [2, 6000]);
  assert.deepEqual([at('30').tier, at('30').surcharge], [2, 6000]);
  assert.equal(at('30').total, 36000);
  assert.equal(at('30').blocked, false);
});

test('pasado el 30 la alumna no puede ingresar (sigue pudiendo pagar con el 20 %)', () => {
  const s = feeStatusOn(fee(), pct, '2026-03-31');
  assert.equal(s.blocked, true);
  assert.equal(s.payable, true);
  assert.equal(s.surcharge, 6000);
  assert.equal(feeStatusOn(fee(), pct, '2026-04-15').blocked, true);
  assert.equal(feeStatusOn(fee(), pct, '2026-03-20').blocked, false);
});

test('en febrero "el 30" es el último día del mes', () => {
  const feb = fee({ due_date: '2026-02-10' });
  assert.equal(lateTier('2026-02-10', '2026-02-28', pct).blocked, false);
  assert.equal(lateTier('2026-02-10', '2026-03-01', pct).blocked, true);
  assert.equal(feeStatusOn(feb, pct, '2026-02-28').tier, 2);
});

test('vencimiento corrido (inscripción tardía): conserva los mismos plazos', () => {
  const late = fee({ due_date: '2026-03-23' });
  assert.equal(feeStatusOn(late, pct, '2026-03-23').surcharge, 0);
  assert.equal(feeStatusOn(late, pct, '2026-03-24').tier, 1);
  assert.equal(feeStatusOn(late, pct, '2026-03-31').tier, 1);
  assert.equal(feeStatusOn(late, pct, '2026-04-02').tier, 1);
  assert.equal(feeStatusOn(late, pct, '2026-04-03').tier, 2);
  assert.equal(feeStatusOn(late, pct, '2026-04-12').blocked, false);
  assert.equal(feeStatusOn(late, pct, '2026-04-13').blocked, true);
});

test('las cuotas en revisión o pagadas no se bloquean ni cambian de escalón', () => {
  assert.equal(feeStatusOn(fee({ status: 'review', surcharge: 0 }), pct, '2026-04-20').blocked, false);
  assert.equal(feeStatusOn(fee({ status: 'paid', paid_amount: 33000, surcharge: 3000 }), pct, '2026-04-20').tier, 0);
});

test('inscripción: pagan las nuevas y quienes dejaron 2 meses o más', () => {
  const all = {};
  assert.equal(owesInscription(null, '2026-03', all), true);          // nunca tuvo cuotas
  assert.equal(owesInscription('2026-02', '2026-03', all), false);    // viene de seguido
  assert.equal(owesInscription('2026-01', '2026-03', all), false);    // faltó solo febrero
  assert.equal(owesInscription('2026-01', '2026-04', all), true);     // faltaron febrero y marzo
  assert.equal(monthsWithoutClasses('2026-01', '2026-06', all), 4);
});

test('inscripción: los meses sin cobro (verano) no cuentan como meses sin clases', () => {
  const verano = { billing_months: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
  assert.equal(owesInscription('2025-12', '2026-03', verano), false); // renueva después del receso
  assert.equal(owesInscription('2025-12', '2026-05', verano), true);  // faltaron marzo y abril
});

test('inscripción por días: se vuelve a cobrar a los 60 días sin clases', () => {
  const all = {};
  assert.equal(owesInscriptionSince(null, '2026-05-10', all), true);               // nunca vino
  assert.equal(owesInscriptionSince('2026-03-10', '2026-05-09', all), false);      // 59 días sin clases
  assert.equal(owesInscriptionSince('2026-03-10', '2026-05-10', all), true);       // 60 días
  assert.equal(owesInscriptionSince('2026-03-10', '2026-08-01', all), true);       // mucho más
  assert.equal(daysWithoutClasses('2026-03-10', '2026-03-12', all), 1);             // sólo el día del medio
});

test('inscripción por días: el receso de verano no cuenta', () => {
  const verano = { billing_months: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
  assert.equal(owesInscriptionSince('2025-12-31', '2026-03-05', verano), false);   // renueva después del receso
  assert.equal(owesInscriptionSince('2025-12-31', '2026-05-15', verano), true);    // faltaron marzo y abril
});

const profe = { commission_percent: 50, inscription_percent: 30, commission_tiers: [{ min: 16, percent: 60 }, { min: 10, percent: 55 }] };

test('profe: porcentaje de la cuota fijo o por tramos de alumnas', () => {
  assert.equal(cuotaPercentFor(profe, 5), 50);
  assert.equal(cuotaPercentFor(profe, 10), 55);
  assert.equal(cuotaPercentFor(profe, 15), 55);
  assert.equal(cuotaPercentFor(profe, 16), 60);
  assert.equal(cuotaPercentFor({ commission_percent: 40 }, 30), 40);        // sin tramos: fijo
  assert.equal(cuotaPercentFor({}, 12), null);                              // sin porcentaje cargado
  assert.equal(cuotaPercentFor({ commission_tiers: [{ min: 8, percent: 45 }] }, 9), 45); // sólo tramos
});

test('profe: cuota e inscripción tienen porcentajes distintos', () => {
  // 16 alumnas con cuota de 30.000 = 480.000 cobrados; 2 inscripciones de 10.000
  const r = owedTo(profe, { fee: 480000, inscription: 20000 }, 16);
  assert.equal(r.percent, 60);
  assert.equal(r.fee, 288000);        // 60 % de la cuota
  assert.equal(r.inscription, 6000);  // 30 % de la inscripción
  assert.equal(r.total, 294000);
});

test('profe: sin porcentaje de inscripción la inscripción queda para la escuela', () => {
  const r = owedTo({ commission_percent: 50 }, { fee: 100000, inscription: 20000 }, 4);
  assert.equal(r.inscription, 0);
  assert.equal(r.total, 50000);
  assert.equal(owedTo({}, { fee: 100, inscription: 0 }, 1).total, null);
});

test('profe: los tramos inválidos se descartan y se ordenan', () => {
  assert.deepEqual(cleanTiers([{ min: 16, percent: 60 }, { min: 0, percent: 10 }, { min: 8, percent: 150 }, { min: 4, percent: 45 }, null]),
    [{ min: 4, percent: 45 }, { min: 16, percent: 60 }]);
});

test('clase de prueba: sólo los días en que da clase, desde mañana', () => {
  const lunMie = { days: [1, 3] };
  // 2026-03-04 es miércoles
  const d = trialDates(lunMie, null, '2026-03-04', 14);
  assert.deepEqual(d, ['2026-03-09', '2026-03-11', '2026-03-16', '2026-03-18']); // hoy (mié 4) no cuenta
  assert.equal(trialDates({ days: [3] }, null, '2026-03-03', 3)[0], '2026-03-04'); // mañana sí
});

test('clase de prueba: un curso de temporada sólo admite sus fechas', () => {
  const verano = { starts_on: '2026-03-10', ends_on: '2026-03-18' };
  assert.deepEqual(trialDates({ days: [1, 3] }, verano, '2026-03-01', 30), ['2026-03-11', '2026-03-16', '2026-03-18']);
});

const person = { fullName: 'Sofía Pérez', email: ' Sofia@Mail.com ', phone: '342 555-1234', birthDate: '1995-05-02' };

test('clase de prueba: datos de una persona adulta', () => {
  const p = cleanPerson(person, { min_age: null, max_age: null }, '2026-03-11');
  assert.equal(p.email, 'sofia@mail.com');
  assert.equal(p.age, 30);
  assert.equal(p.guardian_name, null);
});

test('clase de prueba: menores necesitan responsable, y se respetan las edades de la clase', () => {
  const kid = { ...person, birthDate: '2016-05-02' };
  assert.throws(() => cleanPerson(kid, {}, '2026-03-11'), (e) => e instanceof TrialError && 'guardianName' in e.fields);
  assert.equal(cleanPerson({ ...kid, guardianName: 'Laura Pérez' }, {}, '2026-03-11').guardian_name, 'Laura Pérez');
  assert.throws(() => cleanPerson({ ...person, birthDate: '2016-05-02', guardianName: 'Laura Pérez' }, { min_age: 14 }, '2026-03-11'), (e) => 'birthDate' in e.fields);
  assert.throws(() => cleanPerson(person, { max_age: 12 }, '2026-03-11'), (e) => 'birthDate' in e.fields);
});

test('clase de prueba: valida nombre, email, teléfono y fecha', () => {
  const bad = (o, field) => assert.throws(() => cleanPerson({ ...person, ...o }, {}, '2026-03-11'), (e) => field in e.fields);
  bad({ fullName: 'Sofía' }, 'fullName');
  bad({ email: 'sofia@' }, 'email');
  bad({ phone: '123' }, 'phone');
  bad({ birthDate: '1995-02-31' }, 'birthDate');
  bad({ birthDate: '2030-01-01' }, 'birthDate');
});

import { classOccurrences } from '../lib/dates.js';
test('próxima y última clase de un grupo (lunes y miércoles 18–19:30)', () => {
  const g = { days: [1, 3], start_time: '18:00', end_time: '19:30' };
  // jueves 2026-03-05 10:00
  let o = classOccurrences(g, '2026-03-05', '10:00');
  assert.equal(o.next.date, '2026-03-09'); assert.equal(o.last.date, '2026-03-04');
  // lunes 2026-03-09 a las 17:00: hoy es la próxima; la última fue el miércoles
  o = classOccurrences(g, '2026-03-09', '17:00');
  assert.equal(o.next.date, '2026-03-09'); assert.equal(o.last.date, '2026-03-04');
  // lunes 20:00: ya terminó hoy
  o = classOccurrences(g, '2026-03-09', '20:00');
  assert.equal(o.next.date, '2026-03-11'); assert.equal(o.last.date, '2026-03-09');
  // curso de temporada que ya terminó
  o = classOccurrences(g, '2026-03-05', '10:00', { ends_on: '2026-03-02' });
  assert.equal(o.next, null); assert.equal(o.last.date, '2026-03-02');
});

import { summarize, belowMin } from '../lib/attendance.js';
test('asistencia: porcentaje sobre clases dadas; el aviso cuenta como falta', () => {
  const s = summarize(['present', 'present', 'present', 'absent', 'excused']);
  assert.deepEqual([s.held, s.present, s.absent, s.excused, s.percent], [5, 3, 1, 1, 60]);
  assert.equal(summarize([]).percent, null);
  assert.equal(belowMin(79, 80), true);
  assert.equal(belowMin(80, 80), false);
  assert.equal(belowMin(null, 80), false);
});
