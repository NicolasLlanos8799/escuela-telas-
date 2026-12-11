// Prueba de punta a punta contra un servidor levantado (npm run build && npm start) y una base
// descartable. NO usar contra producción: crea cuentas, inscripciones y cuotas de prueba.
//   BASE=http://localhost:3100 ADMIN_PASSWORD=… CRON_SECRET=… DATABASE_URL=… node scripts/e2e.mjs
import assert from 'node:assert/strict';
import pg from 'pg';

const BASE = process.env.BASE || 'http://localhost:3100';
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

// Limpia datos de pruebas anteriores (solo familias/alumnas/cuotas) y restaura cupos del seed.
await db.query('TRUNCATE fees, enrollment_groups, enrollments, students, files, client_sessions, client_push_subscriptions, clients RESTART IDENTITY CASCADE');
await db.query(`UPDATE class_groups g SET capacity = CASE WHEN p.name = 'Tela baby' THEN 12 WHEN p.name = 'Flexibilidad' THEN 10 ELSE 16 END
                FROM programs p WHERE p.id = g.program_id`);

class Session {
  constructor() { this.cookies = {}; }
  async req(path, { method = 'GET', json, form, headers = {} } = {}) {
    const init = { method, headers: { ...headers, cookie: Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, redirect: 'manual' };
    if (json !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(json); }
    if (form) init.body = form;
    const res = await fetch(BASE + path, init);
    for (const c of res.headers.getSetCookie?.() || []) {
      const [pair] = c.split(';'); const i = pair.indexOf('=');
      const [k, v] = [pair.slice(0, i), pair.slice(i + 1)];
      if (/expires=thu, 01 jan 1970/i.test(c) || v === '') delete this.cookies[k]; else this.cookies[k] = v;
    }
    const type = res.headers.get('content-type') || '';
    const body = type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, body, headers: res.headers };
  }
}

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const file = (buf, name, type) => new File([buf], name, { type });
let step = 0;
const ok = (msg) => console.log(`  ✓ ${String(++step).padStart(2, '0')} ${msg}`);

async function register(s, tag) {
  const email = `familia.${tag}.${Date.now()}@example.com`;
  let r = await s.req('/api/account/auth/register', { method: 'POST', json: { name: `Familia ${tag}`, email, phone: '3425551234', password: 'clave-segura-1' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  // En producción el email se verifica por correo; en la prueba lo marcamos directo.
  await db.query('UPDATE clients SET email_verified = true WHERE lower(email) = lower($1)', [email]);
  r = await s.req('/api/account/auth/login', { method: 'POST', json: { email, password: 'clave-segura-1' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return email;
}
const enrollForm = (data, files = {}) => { const f = new FormData(); f.set('data', JSON.stringify(data)); for (const [k, v] of Object.entries(files)) f.set(k, v); return f; };
let dniSeq = 0;
const student = (n, birth = '2016-04-10') => ({ first_name: `Alumna${n}`, last_name: 'Prueba', dni: String(40000000 + (Date.now() % 1000000) * 10 + (dniSeq++ % 10)), birth_date: birth, emergency_name: 'Mamá Prueba', emergency_phone: '3425550000', guardian_name: 'Mamá Prueba', guardian_dni: '28123456', guardian_phone: '3425550000', accept_terms: true });

console.log('E2E escuela de telas →', BASE);

// ── 0. Acceso: lo privado exige sesión ──
const anon = new Session();
assert.equal((await anon.req('/api/admin/summary')).status, 401); ok('el panel exige sesión');
assert.equal((await anon.req('/api/account/fees')).status, 401); ok('la cuenta exige sesión');
assert.equal((await anon.req('/account/cuotas')).status, 307); ok('las pantallas privadas redirigen al login');

// ── 1. Admin: login y precios ──
const admin = new Session();
let r = await admin.req('/api/auth/login', { method: 'POST', json: { password: 'incorrecta' } });
assert.equal(r.status, 401); ok('contraseña de admin incorrecta rechazada');
r = await admin.req('/api/auth/login', { method: 'POST', json: { password: process.env.ADMIN_PASSWORD } });
assert.equal(r.status, 200, JSON.stringify(r.body)); ok('login de admin');

r = await admin.req('/api/admin/catalog');
const programs = r.body.programs;
const byName = (n) => programs.find((p) => p.name === n);
const infantil = byName('Tela infantil'), juvenil = byName('Tela juvenil/adulto'), baby = byName('Tela baby'), flex = byName('Flexibilidad'), comp = byName('Competencia');
for (const [p, fee] of [[infantil, 30000], [juvenil, 38000], [baby, 25000], [flex, 20000]]) {
  for (const g of p.groups) {
    r = await admin.req(`/api/admin/catalog/group/${g.id}`, { method: 'PATCH', json: { monthly_fee: fee } });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
}
const plan3 = comp.plans.find((p) => p.name === 'Plan 3');
r = await admin.req(`/api/admin/catalog/plan/${plan3.id}`, { method: 'PATCH', json: { monthly_fee: 60000 } });
assert.equal(r.status, 200);
ok('la dueña carga precios de grupos y planes');

r = await admin.req('/api/admin/settings', { method: 'PATCH', json: { payment_instructions: 'Alias: escuela.telas', surcharge_type: 'percent', surcharge_value: 10 } });
assert.equal(r.status, 200); ok('configuración guardada');

// ── 2. Familia A: inscripción con archivos ──
const A = new Session();
await register(A, 'A');
const g2 = infantil.groups.find((g) => g.label === 'Grupo 2'); // L/Mi 19:30–21:00
const stA = student('A');
r = await A.req('/api/account/students', { method: 'POST', form: enrollForm({ student: stA, selections: [{ groupId: g2.id }] }, { dni: file(png, 'dni.png', 'image/png'), certificado: file(pdf, 'cert.pdf', 'application/pdf') }) });
assert.equal(r.status, 201, JSON.stringify(r.body));
assert.equal(r.body.docsMissing.length, 0); ok('inscripción de menor con DNI y certificado');
const studentA = r.body.student.id;

r = await A.req('/api/account/fees');
assert.equal(r.body.fees.length, 1);
let feeA = r.body.fees[0];
assert.equal(feeA.amount, 30000);
assert.equal(feeA.overdue, false);
ok(`se generó la cuota del mes (${feeA.period}), vence ${feeA.due_date}, sin recargo por ser inscripción tardía (gracia)`);

// archivo: validación por contenido
r = await A.req('/api/account/students', { method: 'POST', form: enrollForm({ studentId: studentA, selections: [{ groupId: baby.groups[0].id }] }, { dni: file(Buffer.from('<script>alert(1)</script>'), 'x.png', 'image/png') }) });
assert.equal(r.status, 400); ok('un archivo que no es imagen/PDF se rechaza aunque diga ser PNG');
r = await A.req('/api/account/students', { method: 'POST', form: enrollForm({ studentId: studentA, selections: [{ groupId: baby.groups[0].id }] }, { dni: file(Buffer.concat([png, Buffer.alloc(2.5 * 1024 * 1024)]), 'big.png', 'image/png') }) });
assert.equal(r.status, 400); ok('un archivo de más de 2 MB se rechaza');

// duplicado de DNI
const B = new Session();
await register(B, 'B');
r = await B.req('/api/account/students', { method: 'POST', form: enrollForm({ student: { ...student('B'), dni: stA.dni }, selections: [{ groupId: g2.id }] }) });
assert.equal(r.status, 400); assert.ok(r.body.fields?.dni); ok('no permite dos alumnas con el mismo DNI');

// validaciones
r = await B.req('/api/account/students', { method: 'POST', form: enrollForm({ student: { ...student('B'), guardian_name: '', birth_date: '2015-01-01' }, selections: [{ groupId: g2.id }] }) });
assert.equal(r.status, 400); assert.ok(r.body.fields.guardian_name); ok('menor de edad sin responsable: rechazado');

// ── 3. Horarios que se pisan ──
const j1 = juvenil.groups.find((g) => g.label === 'Grupo 1'); // L/Mi 16:30–18:30
const j2 = juvenil.groups.find((g) => g.label === 'Grupo 2'); // Ma/Ju 19–21
const cuerda = byName('Tela y cuerda juvenil/adulto'); // L/Mi 10–11:30
const i1 = infantil.groups.find((g) => g.label === 'Grupo 1'); // L/Mi 18:00–19:30  (pisa con j1)
r = await A.req('/api/account/students', { method: 'POST', form: enrollForm({ studentId: studentA, selections: [{ groupId: i1.id }] }) });
assert.equal(r.status, 409); assert.match(r.body.error, /superponen|ya está inscripta/); ok('no deja inscribir en dos grupos del mismo día y horario (o la misma clase dos veces)');
r = await A.req('/api/account/students', { method: 'POST', form: enrollForm({ studentId: studentA, selections: [{ groupId: cuerda.groups[0].id }, { groupId: j2.id }] }) });
assert.equal(r.status, 201, JSON.stringify(r.body));
assert.equal(r.body.enrollments.length, 2); ok('inscribe en varias clases a la vez (tela y cuerda + juvenil G2)');

// ── 4. Cupo ──
const babyG = baby.groups[0];
r = await admin.req(`/api/admin/catalog/group/${babyG.id}`, { method: 'PATCH', json: { capacity: 1 } });
r = await B.req('/api/account/students', { method: 'POST', form: enrollForm({ student: student('B'), selections: [{ groupId: babyG.id }] }) });
assert.equal(r.status, 201, JSON.stringify(r.body)); const enrBaby = r.body.enrollments[0];
const C = new Session();
await register(C, 'C');
r = await C.req('/api/account/students', { method: 'POST', form: enrollForm({ student: student('C'), selections: [{ groupId: babyG.id }] }) });
assert.equal(r.status, 409); assert.match(r.body.error, /cupo/); ok('el grupo completo rechaza a la siguiente alumna');
r = await anon.req('/api/public/catalog');
assert.equal(r.body.programs.find((p) => p.name === 'Tela baby').groups[0].full, true); ok('la portada muestra el grupo como completo');

// carrera: 2 inscripciones simultáneas en un grupo con 1 lugar
const g3 = infantil.groups.find((g) => g.label === 'Grupo 3');
await admin.req(`/api/admin/catalog/group/${g3.id}`, { method: 'PATCH', json: { capacity: 1 } });
const D = new Session(), E = new Session();
await Promise.all([register(D, 'D'), register(E, 'E')]);
const race = await Promise.all([D, E].map((s, i) => s.req('/api/account/students', { method: 'POST', form: enrollForm({ student: student('R' + i), selections: [{ groupId: g3.id }] }) })));
assert.deepEqual(race.map((x) => x.status).sort(), [201, 409]); ok('dos inscripciones simultáneas por el último lugar: gana una sola');

// ── 5. Baja libera el cupo y cancela cuotas futuras ──
await db.query(`INSERT INTO fees (enrollment_id, student_id, teacher_id, period, description, amount, due_date)
                SELECT id, student_id, teacher_id, '2099-01', label, monthly_fee, '2099-01-10' FROM enrollments WHERE id = $1`, [enrBaby.id]);
r = await C.req(`/api/account/enrollments/${enrBaby.id}/baja`, { method: 'POST', json: {} });
assert.equal(r.status, 404); ok('no se puede dar de baja la inscripción de otra familia');
r = await B.req(`/api/account/enrollments/${enrBaby.id}/baja`, { method: 'POST', json: { reason: 'Mudanza' } });
assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.cancelledFees, 1); ok('baja: cancela la cuota de meses futuros');
const { rows: cur } = await db.query(`SELECT status FROM fees WHERE enrollment_id = $1 AND period <> '2099-01'`, [enrBaby.id]);
assert.equal(cur[0].status, 'pending'); ok('la cuota del mes en curso se mantiene');
r = await B.req(`/api/account/enrollments/${enrBaby.id}/baja`, { method: 'POST', json: {} });
assert.equal(r.status, 409); ok('no se puede dar de baja dos veces');
r = await C.req('/api/account/students', { method: 'POST', form: enrollForm({ student: student('C'), selections: [{ groupId: babyG.id }] }) });
assert.equal(r.status, 201, JSON.stringify(r.body)); ok('el cupo liberado por la baja lo toma otra alumna');

// ── 6. Competencia ──
const grp = (comp_, label) => comp.groups.find((g) => g.component === comp_ && g.label === label).id;
const F = new Session();
await register(F, 'F');
const stF = student('F', '2008-02-02'); stF.guardian_name = ''; stF.guardian_dni = ''; stF.guardian_phone = '';
r = await F.req('/api/account/students', { method: 'POST', form: enrollForm({ student: stF, selections: [{ planId: plan3.id, groupIds: [grp('entrenamiento', 'Grupo 1')] }] }) });
assert.equal(r.status, 400); assert.match(r.body.error, /Práctica libre|Preparación/); ok('plan incompleto: rechaza (faltan componentes)');
r = await F.req('/api/account/students', { method: 'POST', form: enrollForm({ student: stF, selections: [{ planId: plan3.id, groupIds: [grp('entrenamiento', 'Grupo 1'), grp('preparacion_fisica', 'Grupo 1'), grp('practica_libre', 'Grupo 2')] }] }) });
assert.equal(r.status, 201, JSON.stringify(r.body)); assert.equal(r.body.enrollments[0].status, 'pending');
const enrComp = r.body.enrollments[0].id; ok('plan 3 válido: queda pendiente de aprobación');
r = await F.req('/api/account/fees'); assert.equal(r.body.fees.length, 0); ok('sin aprobar no se genera cuota');
r = await admin.req(`/api/admin/enrollments/${enrComp}`, { method: 'PATCH', json: { action: 'approve' } });
assert.equal(r.status, 200, JSON.stringify(r.body));
r = await F.req('/api/account/fees'); assert.equal(r.body.fees.length, 1); assert.equal(r.body.fees[0].amount, 60000); ok('la dueña aprueba → se genera la cuota del plan (60.000)');

// ── 7. Pagos ──
r = await A.req('/api/account/fees'); feeA = r.body.fees.find((f) => f.amount === 30000);
let form = new FormData(); form.set('file', file(png, 'comprobante.png', 'image/png'));
r = await A.req(`/api/account/fees/${feeA.id}/transfer`, { method: 'POST', form });
assert.equal(r.status, 200, JSON.stringify(r.body)); ok('la familia informa una transferencia con comprobante → en revisión');
r = await B.req(`/api/account/fees/${feeA.id}/proof`); assert.equal(r.status, 404); ok('otra familia no puede ver el comprobante');
r = await A.req(`/api/account/fees/${feeA.id}/proof`); assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'private, no-store'); ok('la dueña del comprobante sí, sin caché');
r = await admin.req(`/api/admin/fees/${feeA.id}/proof`); assert.equal(r.status, 200); ok('el panel puede ver el comprobante');
r = await admin.req(`/api/admin/fees/${feeA.id}`, { method: 'PATCH', json: { action: 'paid', method: 'transferencia' } });
assert.equal(r.status, 200); ok('la dueña aprueba la transferencia → pagada');
r = await A.req('/api/account/fees'); assert.equal(r.body.fees.find((f) => f.id === feeA.id).status, 'paid');

// recargo: cuota vencida
r = await A.req('/api/account/fees');
const late = r.body.fees.find((f) => f.status === 'pending' && f.amount > 0);
assert.ok(late, 'debe haber una cuota pendiente con importe');
await db.query(`UPDATE fees SET due_date = current_date - 5 WHERE id = $1`, [late.id]);
r = await A.req('/api/account/fees');
const lateNow = r.body.fees.find((f) => f.id === late.id);
assert.equal(lateNow.overdue, true); assert.equal(lateNow.surcharge, Math.round(late.amount * 0.1 * 100) / 100); assert.equal(lateNow.total, late.amount + lateNow.surcharge);
ok(`cuota vencida: $${late.amount} + recargo 10% = $${lateNow.total}`);
// transferencia informada A TIEMPO conserva 0 recargo aunque se apruebe tarde
await db.query(`UPDATE fees SET due_date = current_date + 2 WHERE id = $1`, [late.id]);
form = new FormData(); form.set('file', file(pdf, 'c.pdf', 'application/pdf'));
r = await A.req(`/api/account/fees/${late.id}/transfer`, { method: 'POST', form }); assert.equal(r.status, 200);
await db.query(`UPDATE fees SET due_date = current_date - 20 WHERE id = $1`, [late.id]); // pasa el tiempo
r = await admin.req(`/api/admin/fees/${late.id}`, { method: 'PATCH', json: { action: 'paid', method: 'transferencia' } });
const { rows: [paid] } = await db.query('SELECT surcharge, paid_amount FROM fees WHERE id = $1', [late.id]);
assert.equal(Number(paid.surcharge), 0); ok('transferencia informada antes del vencimiento no paga recargo aunque se apruebe después');
// rechazo vuelve a pendiente
const fee2 = (await F.req('/api/account/fees')).body.fees[0];
form = new FormData(); form.set('file', file(png, 'x.png', 'image/png'));
await F.req(`/api/account/fees/${fee2.id}/transfer`, { method: 'POST', form });
r = await admin.req(`/api/admin/fees/${fee2.id}`, { method: 'PATCH', json: { action: 'reject', note: 'Importe incorrecto' } });
assert.equal(r.status, 200);
assert.equal((await F.req('/api/account/fees')).body.fees[0].status, 'pending'); ok('comprobante rechazado: la cuota vuelve a pendiente con el motivo');
// Mercado Pago sin configurar
r = await F.req(`/api/account/fees/${fee2.id}/mercadopago`, { method: 'POST' });
assert.equal(r.status, 409); ok('Mercado Pago sin credenciales: mensaje claro, sin romper');

// ── 8. Panel: listado por profe, CSV, alumnas ──
r = await admin.req('/api/admin/fees');
assert.ok(r.body.byTeacher.length >= 3); ok(`cuotas del mes agrupadas por profe: ${r.body.byTeacher.map((t) => t.teacher).join(', ')}`);
const tId = r.body.byTeacher.find((t) => t.teacher === 'Tati Argüello').teacherId;
r = await admin.req(`/api/admin/fees?teacher=${tId}`);
assert.ok(r.body.fees.every((f) => f.teacher_name === 'Tati Argüello')); ok('filtro por profe');
r = await admin.req(`/api/admin/fees/export?teacher=${tId}`);
assert.equal(r.status, 200); assert.match(r.body.toString('utf8'), /Tati Argüello/); ok('exporta CSV');
r = await admin.req('/api/admin/students?q=AlumnaA'); assert.equal(r.body.students.length, 1);
r = await admin.req(`/api/admin/students/${studentA}/files/dni`); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/png'); ok('la dueña ve el DNI cargado');
r = await B.req(`/api/account/students/${studentA}/files/dni`); assert.equal(r.status, 404); ok('otra familia no ve el DNI');
r = await admin.req(`/api/admin/students/${studentA}`, { method: 'PATCH', json: { docs_status: 'observado', docs_note: 'Certificado vencido' } });
assert.equal(r.status, 200); ok('la dueña observa la documentación');
r = await admin.req('/api/admin/summary'); assert.ok(r.body.counts.active_students >= 3); ok('resumen del tablero');

// ── 9. Cambio de precio con aplicación a vigentes ──
r = await admin.req(`/api/admin/catalog/group/${babyG.id}`, { method: 'PATCH', json: { monthly_fee: 27000, apply_to_existing: true } });
assert.equal(r.body.updatedEnrollments, 1);
const flexFee = (await C.req('/api/account/fees')).body.fees.find((f) => f.amount === 27000);
assert.ok(flexFee); ok('suba de precio aplicada a inscriptas vigentes y cuota impaga');

// ── 10. Cron ──
r = await anon.req('/api/cron/fees'); assert.equal(r.status, 401); ok('el cron exige su secreto');
await db.query(`UPDATE fees SET due_date = current_date WHERE id = $1`, [flexFee.id]);
r = await anon.req('/api/cron/fees', { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
assert.equal(r.status, 200, JSON.stringify(r.body)); ok(`cron OK: ${JSON.stringify(r.body)}`);
const before = (await db.query('SELECT count(*)::int n FROM fees')).rows[0].n;
await anon.req('/api/cron/fees', { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
assert.equal((await db.query('SELECT count(*)::int n FROM fees')).rows[0].n, before); ok('el cron es idempotente (no duplica cuotas)');

// ── 11. Webhook ──
r = await anon.req('/api/webhooks/mercadopago?type=payment&data.id=123', { method: 'POST', json: {} });
assert.equal(r.status, 200); ok('webhook sin Mercado Pago configurado: responde 200 y no hace nada');

console.log('\nTodo OK ✔');
await db.end();
