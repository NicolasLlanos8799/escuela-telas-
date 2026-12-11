import test from 'node:test';
import assert from 'node:assert/strict';
import { surchargeFor, initialDueDate, feeStatusOn, isBillingMonth } from '../lib/fees.js';
import { ageOn, formatSchedule, groupsOverlap, addDays, diffDays, addMonths, todayIn } from '../lib/dates.js';

const pct = { surcharge_type: 'percent', surcharge_value: 10 };
const fixed = { surcharge_type: 'fixed', surcharge_value: 2500 };
const fee = (o = {}) => ({ amount: 30000, due_date: '2026-03-10', status: 'pending', surcharge: 0, ...o });

test('recargo porcentual y fijo', () => {
  assert.equal(surchargeFor(30000, pct), 3000);
  assert.equal(surchargeFor(33333, pct), 3333.3);
  assert.equal(surchargeFor(30000, fixed), 2500);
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

test('cuota pagada, condonada y cancelada no son pagables', () => {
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
