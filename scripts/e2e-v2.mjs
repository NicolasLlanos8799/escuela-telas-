// Prueba de punta a punta de: lista de espera, carga manual, renovación anual y acceso de profes.
// Mismo uso que e2e.mjs (base DESCARTABLE; borra familias/alumnas/cuotas):
//   BASE=http://localhost:3100 ADMIN_PASSWORD=… CRON_SECRET=… DATABASE_URL=… node scripts/e2e-v2.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import pg from 'pg';

const BASE = process.env.BASE || 'http://localhost:3100';
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query('TRUNCATE fees, waitlist, enrollment_groups, enrollments, students, files, client_sessions, client_push_subscriptions, clients, teacher_sessions RESTART IDENTITY CASCADE');
await db.query(`UPDATE class_groups g SET capacity = CASE WHEN p.name = 'Tela baby' THEN 12 WHEN p.name = 'Flexibilidad' THEN 10 ELSE 16 END FROM programs p WHERE p.id = g.program_id`);
await db.query(`UPDATE teachers SET email = NULL, password_hash = NULL, reset_token = NULL`);
await db.query(`UPDATE settings SET renewal_open = false, renewal_year = NULL, waitlist_enabled = true, waitlist_hold_hours = 48`);
const baseYear = (await db.query('SELECT enrollment_year FROM settings')).rows[0].enrollment_year;

class Session {
  constructor() { this.cookies = {}; }
  async req(path, { method = 'GET', json, headers = {} } = {}) {
    const init = { method, headers: { ...headers, cookie: Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ') }, redirect: 'manual' };
    if (json !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(json); }
    const res = await fetch(BASE + path, init);
    for (const c of res.headers.getSetCookie?.() || []) {
      const [pair] = c.split(';'); const i = pair.indexOf('=');
      const [k, v] = [pair.slice(0, i), pair.slice(i + 1)];
      if (/expires=thu, 01 jan 1970/i.test(c) || v === '') delete this.cookies[k]; else this.cookies[k] = v;
    }
    const type = res.headers.get('content-type') || '';
    return { status: res.status, body: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
  }
}
let step = 0;
const ok = (m) => console.log(`  ✓ ${String(++step).padStart(2, '0')} ${m}`);
let seq = 0;
const dni = () => String(41000000 + (Date.now() % 100000) * 10 + (seq++ % 10));
const kid = (n) => ({ first_name: `Alumna${n}`, last_name: 'Espera', dni: dni(), birth_date: '2016-04-10', emergency_name: 'Mamá', emergency_phone: '3425550000', guardian_name: 'Mamá', guardian_dni: '28123456', guardian_phone: '3425550000', accept_terms: true });

// Familia con sesión creada directo en la base (evita el límite de registros por hora).
async function family(tag) {
  const { rows } = await db.query(`INSERT INTO clients (name, email, password_hash, email_verified) VALUES ($1, $2, 'x', true) RETURNING id`, [`Familia ${tag}`, `v2.${tag}.${Date.now()}@example.com`]);
  const token = crypto.randomBytes(32).toString('hex');
  await db.query(`INSERT INTO client_sessions (client_id, token_hash, expires_at) VALUES ($1, $2, now() + interval '1 day')`, [rows[0].id, crypto.createHash('sha256').update(token).digest('hex')]);
  const s = new Session(); s.cookies.client_session = token; s.clientId = rows[0].id; return s;
}
const enroll = (s, data) => { const f = new FormData(); f.set('data', JSON.stringify(data)); return s.req('/api/account/students', { method: 'POST', form: f }); };
// (Session.req no arma multipart: lo hacemos acá)
Session.prototype.post = async function post(path, form) {
  const res = await fetch(BASE + path, { method: 'POST', body: form, headers: { cookie: Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ') } });
  return { status: res.status, body: await res.json() };
};
const enrollForm = (s, data) => { const f = new FormData(); f.set('data', JSON.stringify(data)); return s.post('/api/account/students', f); };

console.log('E2E v2 →', BASE);
const admin = new Session();
let r = await admin.req('/api/auth/login', { method: 'POST', json: { password: process.env.ADMIN_PASSWORD } });
assert.equal(r.status, 200); ok('login de admin');
const cat = (await admin.req('/api/admin/catalog')).body;
const prog = (n) => cat.programs.find((p) => p.name === n);
const juvenil = prog('Tela juvenil/adulto'), infantil = prog('Tela infantil'), baby = prog('Tela baby'), comp = prog('Competencia');
for (const p of [juvenil, infantil, baby]) for (const g of p.groups) await admin.req(`/api/admin/catalog/group/${g.id}`, { method: 'PATCH', json: { monthly_fee: 30000 } });

// ───────────── Lista de espera ─────────────
const byLabel = (p, l) => p.groups.find((g) => g.label === l);
const j1 = byLabel(juvenil, 'Grupo 1');
await admin.req(`/api/admin/catalog/group/${j1.id}`, { method: 'PATCH', json: { capacity: 1 } });
const G = await family('G'), H = await family('H'), I = await family('I');

r = await enrollForm(G, { student: kid('G'), selections: [{ groupId: j1.id }] });
assert.equal(r.status, 201, JSON.stringify(r.body)); const enrG = r.body.enrollments[0].id; ok('G toma el único lugar');

r = await H.req('/api/account/waitlist', { method: 'POST', json: { student: kid('H'), groupId: baby.groups[0].id } });
assert.equal(r.status, 409); assert.match(r.body.error, /todavía hay lugar/i); ok('no deja anotarse en lista si el grupo tiene lugar');
r = await enrollForm(H, { student: kid('H'), selections: [{ groupId: j1.id }] });
assert.equal(r.status, 409); ok('grupo completo: inscripción directa rechazada');
r = await H.req('/api/account/waitlist', { method: 'POST', json: { student: kid('H'), groupId: j1.id } });
assert.equal(r.status, 201, JSON.stringify(r.body)); assert.equal(r.body.position, 1); const studentH = r.body.studentId; ok('H entra a la lista de espera (puesto 1) con alumna nueva');
r = await H.req('/api/account/waitlist', { method: 'POST', json: { studentId: studentH, groupId: j1.id } });
assert.equal(r.status, 409); ok('no se puede anotar dos veces en el mismo grupo');
r = await I.req('/api/account/waitlist', { method: 'POST', json: { student: kid('I'), groupId: j1.id } });
assert.equal(r.body.position, 2); const studentI = r.body.studentId; ok('I queda en el puesto 2');
r = await H.req('/api/account/waitlist'); assert.equal(r.body.entries[0].position, 1); ok('la familia ve su puesto');

r = await admin.req('/api/admin/waitlist'); assert.equal(r.body.entries.length, 2); ok('el panel ve la fila completa');

// Baja de G → se ofrece a H (reservado), I no puede saltear
r = await G.req(`/api/account/enrollments/${enrG}/baja`, { method: 'POST', json: {} });
assert.equal(r.status, 200);
r = await H.req('/api/account/waitlist'); assert.equal(r.body.entries[0].status, 'offered'); assert.ok(r.body.entries[0].offer_expires_at); ok('al liberarse el lugar, se le ofrece a H');
r = await enrollForm(I, { studentId: studentI, selections: [{ groupId: j1.id }] });
assert.equal(r.status, 409); ok('I no puede saltearse la fila mientras el lugar está reservado');
r = await anonCatalog(); assert.equal(r.groups.find((g) => g.id === j1.id).full, true); ok('el lugar reservado no aparece como libre en la portada');
async function anonCatalog() { const x = await new Session().req('/api/public/catalog'); return { groups: x.body.programs.find((p) => p.name === 'Tela juvenil/adulto').groups }; }
r = await enrollForm(H, { studentId: studentH, selections: [{ groupId: j1.id }] });
assert.equal(r.status, 201, JSON.stringify(r.body)); ok('H aprovecha su lugar reservado y se inscribe');
const { rows: wl } = await db.query(`SELECT status FROM waitlist WHERE student_id = $1`, [studentH]);
assert.equal(wl[0].status, 'enrolled'); ok('su anotación pasa a "inscripta"');

// Más cupo → I recibe oferta; si la deja vencer, pasa a vencida
await admin.req(`/api/admin/catalog/group/${j1.id}`, { method: 'PATCH', json: { capacity: 2 } });
r = await I.req('/api/account/waitlist'); assert.equal(r.body.entries[0].status, 'offered'); ok('subir el cupo ofrece el lugar nuevo a la siguiente');
await db.query(`UPDATE waitlist SET offer_expires_at = now() - interval '1 hour' WHERE student_id = $1`, [studentI]);
r = await new Session().req('/api/cron/fees', { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
assert.equal(r.status, 200);
r = await I.req('/api/account/waitlist'); assert.equal(r.body.entries.length, 0); ok('oferta no aprovechada: vence y sale de la fila');
r = await admin.req('/api/admin/waitlist'); assert.equal(r.body.entries.length, 0);

// Cancelar y "inscribir ya" desde el panel
await admin.req(`/api/admin/catalog/group/${j1.id}`, { method: 'PATCH', json: { capacity: 1 } });
const J = await family('J');
r = await J.req('/api/account/waitlist', { method: 'POST', json: { student: kid('J'), groupId: j1.id } }); const wJ = (await J.req('/api/account/waitlist')).body.entries[0];
r = await admin.req(`/api/admin/waitlist/${wJ.id}`, { method: 'PATCH', json: { action: 'enroll' } });
assert.equal(r.status, 200, JSON.stringify(r.body)); ok('la dueña inscribe desde la lista aunque el grupo esté completo');
r = await J.req('/api/account/students'); assert.equal(r.body.students[0].enrollments.length, 1);
const K = await family('K');
r = await K.req('/api/account/waitlist', { method: 'POST', json: { student: kid('K'), groupId: j1.id } });
const wK = (await K.req('/api/account/waitlist')).body.entries[0];
r = await K.req(`/api/account/waitlist/${wK.id}`, { method: 'DELETE' }); assert.equal(r.status, 200);
r = await J.req(`/api/account/waitlist/${wK.id}`, { method: 'DELETE' }); assert.equal(r.status, 404); ok('salir de la lista: sólo la dueña de la anotación puede');
await admin.req(`/api/admin/settings`, { method: 'PATCH', json: { waitlist_enabled: false } });
r = await K.req('/api/account/waitlist', { method: 'POST', json: { student: kid('K2'), groupId: j1.id } });
assert.equal(r.status, 409); ok('con la lista desactivada no se puede anotar');
await admin.req(`/api/admin/settings`, { method: 'PATCH', json: { waitlist_enabled: true } });

// ───────────── Carga manual de la escuela ─────────────
const plan1 = comp.plans.find((p) => p.name === 'Plan 1');
const entr = comp.groups.filter((g) => g.component === 'entrenamiento');
const body = { client: { name: 'Marta Gómez', email: `marta.${Date.now()}@example.com`, phone: '3425551111' }, student: kid('M'), selections: [{ groupId: byLabel(infantil, 'Grupo 3').id }, { planId: plan1.id, groupIds: [entr[0].id] }] };
r = await admin.req('/api/admin/enrollments', { method: 'POST', json: body });
assert.equal(r.status, 201, JSON.stringify(r.body));
assert.equal(r.body.enrollments.length, 2); assert.ok(r.body.enrollments.every((e) => e.status === 'active')); assert.ok(r.body.inviteLink);
const invite = r.body.inviteLink; const manualStudent = r.body.student.id; ok('carga manual: familia nueva + alumna + clase + competencia confirmada directo');
r = await admin.req('/api/admin/enrollments', { method: 'POST', json: { ...body, student: kid('M2') } });
assert.equal(r.status, 409); ok('el email de una familia existente no se duplica');
const { rows: mf } = await db.query(`SELECT count(*)::int n FROM fees f JOIN enrollments e ON e.id = f.enrollment_id WHERE e.student_id = $1`, [manualStudent]);
assert.equal(mf[0].n, 2); ok('se generaron las cuotas del mes');
const { rows: terms } = await db.query('SELECT terms_accepted_at FROM students WHERE id = $1', [manualStudent]);
assert.equal(terms[0].terms_accepted_at, null); ok('la carga manual no inventa que la familia aceptó las condiciones');

r = await admin.req('/api/admin/clients?q=Marta'); assert.equal(r.body.clients[0].students.length, 1); ok('búsqueda de familias');
r = await admin.req('/api/admin/enrollments', { method: 'POST', json: { clientId: r.body.clients[0].id, studentId: manualStudent, selections: [{ groupId: j1.id }] } });
assert.equal(r.status, 409); ok('grupo completo: la carga manual también respeta el cupo…');
r = await admin.req('/api/admin/enrollments', { method: 'POST', json: { clientId: (await admin.req('/api/admin/clients?q=Marta')).body.clients[0].id, studentId: manualStudent, selections: [{ groupId: j1.id }], force: true } });
assert.equal(r.status, 201, JSON.stringify(r.body)); ok('…salvo que la dueña elija pasarse del cupo');

// La familia crea su contraseña con el enlace y ve lo que se cargó
const token = new URL(invite).searchParams.get('token');
const M = new Session();
r = await M.req('/api/account/auth/reset-password', { method: 'POST', json: { token, password: 'clave-nueva-123' } }); assert.equal(r.status, 200);
r = await M.req('/api/account/auth/login', { method: 'POST', json: { email: body.client.email, password: 'clave-nueva-123' } });
assert.equal(r.status, 200, JSON.stringify(r.body));
r = await M.req('/api/account/students'); assert.equal(r.body.students[0].enrollments.length, 3); ok('la familia creó su contraseña con el enlace y ya ve sus inscripciones');
r = await new Session().req('/api/account/auth/reset-password', { method: 'POST', json: { token, password: 'otra-clave-123' } });
assert.equal(r.status, 400); ok('el enlace sirve una sola vez');

// ───────────── Renovación anual ─────────────
r = await G.req('/api/account/renewals', {}); assert.equal(r.body.open, false);
r = await J.req('/api/account/renewals', { method: 'POST', json: { ids: [1] } }); assert.equal(r.status, 409); ok('sin renovación abierta no se puede renovar');
r = await admin.req('/api/admin/renewals', { method: 'POST', json: { action: 'open' } });
assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.renewal.renewalYear, baseYear + 1); ok(`la dueña abre la renovación ${baseYear + 1}`);
r = await admin.req('/api/admin/renewals', { method: 'POST', json: { action: 'open' } }); assert.equal(r.status, 409);
r = await J.req('/api/account/renewals'); assert.equal(r.body.items.length, 1); const renewId = r.body.items[0].id;
r = await H.req('/api/account/renewals'); const hItem = r.body.items[0];
r = await J.req('/api/account/renewals', { method: 'POST', json: { ids: [hItem.id] } });
assert.equal(r.body.results.length, 0); ok('no se puede renovar la inscripción de otra familia');
r = await J.req('/api/account/renewals', { method: 'POST', json: { ids: [renewId] } });
assert.equal(r.status, 200); assert.equal(r.body.results[0].ok, true); ok('la familia renueva con un click');
r = await J.req('/api/account/renewals', { method: 'POST', json: { ids: [renewId] } });
assert.equal(r.body.results[0].already, true); ok('renovar dos veces no duplica');
const { rows: ren } = await db.query(`SELECT e.year, e.status, (SELECT count(*)::int FROM fees f WHERE f.enrollment_id = e.id) AS fees FROM enrollments e WHERE e.id <> $1 AND e.year = $2`, [renewId, baseYear + 1]);
assert.equal(ren.length, 1); assert.equal(ren[0].status, 'active'); assert.equal(ren[0].fees, 0); ok('la inscripción del año nuevo existe y todavía no genera cuota');
r = await admin.req('/api/admin/renewals'); assert.equal(r.body.renewal.renewed, 1); assert.ok(r.body.renewal.total > 1); ok('el panel cuenta renovadas y pendientes');
// el lugar renovado queda reservado: el año nuevo no se llena con gente nueva antes de cerrar
r = await admin.req('/api/admin/renewals', { method: 'POST', json: { action: 'remind' } }); assert.equal(r.status, 200);
r = await admin.req('/api/admin/renewals', { method: 'POST', json: { action: 'close' } });
assert.equal(r.status, 200); assert.equal(r.body.year, baseYear + 1); ok('cerrar la renovación pasa la inscripción general al año nuevo');
r = await new Session().req('/api/public/catalog'); assert.equal(r.body.year, baseYear + 1);
const gJ = r.body.programs.find((p) => p.name === 'Tela juvenil/adulto').groups[0];
assert.equal(gJ.left, 0); ok('el grupo del año nuevo ya tiene ocupado el lugar de la alumna que renovó');
await db.query(`UPDATE settings SET enrollment_year = $1`, [baseYear]); // dejar la base como estaba para las demás pruebas

// ───────────── Acceso de profes ─────────────
const tati = cat.teachers.find((t) => t.name === 'Tati Argüello');
const sheila = cat.teachers.find((t) => t.name === 'Sheila Garavelli');
r = await admin.req(`/api/admin/teachers/${tati.id}/access`, { method: 'POST', json: { action: 'invite' } });
assert.equal(r.status, 409); ok('sin email no se puede dar acceso');
await admin.req(`/api/admin/catalog/teacher/${tati.id}`, { method: 'PATCH', json: { email: 'tati@example.com' } });
r = await admin.req(`/api/admin/teachers/${tati.id}/access`, { method: 'POST', json: { action: 'invite' } });
assert.equal(r.status, 200); const tToken = new URL(r.body.link).searchParams.get('token'); ok('la dueña invita a la profe');
const T = new Session();
r = await T.req('/api/profe/groups'); assert.equal(r.status, 401); ok('el panel de profes exige sesión');
r = await T.req('/api/profe/auth/login', { method: 'POST', json: { email: 'tati@example.com', password: 'lo-que-sea-123' } }); assert.equal(r.status, 401);
r = await T.req('/api/profe/auth/set-password', { method: 'POST', json: { token: tToken, password: 'corta' } }); assert.equal(r.status, 400);
r = await T.req('/api/profe/auth/set-password', { method: 'POST', json: { token: tToken, password: 'profe-clave-123' } }); assert.equal(r.status, 200);
r = await T.req('/api/profe/auth/set-password', { method: 'POST', json: { token: tToken, password: 'profe-clave-456' } }); assert.equal(r.status, 400); ok('elige su contraseña (el enlace sirve una vez)');
r = await T.req('/api/profe/auth/login', { method: 'POST', json: { email: 'TATI@example.com', password: 'profe-clave-123' } }); assert.equal(r.status, 200); ok('la profe ingresa');

// Hay alumnas en Tela infantil: A de infantil G2 (de e2e.mjs no, esta base se vació) → cargamos una
const stI = (await admin.req('/api/admin/enrollments', { method: 'POST', json: { client: { name: 'Fam Infantil' }, student: kid('Inf'), selections: [{ groupId: byLabel(infantil, 'Grupo 2').id }] } })).body;
r = await T.req('/api/profe/groups'); assert.equal(r.status, 200);
assert.ok(r.body.groups.every((g) => g.program_name === 'Tela infantil'), 'sólo sus clases');
const gi = r.body.groups.find((g) => g.id === byLabel(infantil, 'Grupo 2').id);
assert.ok(gi.students.some((s) => s.name.includes('AlumnaInf'))); assert.equal(gi.students[0].dni, undefined); ok('ve sus grupos y alumnas, sin DNI');
assert.ok(!JSON.stringify(r.body).includes('AlumnaH') && !JSON.stringify(r.body).includes('AlumnaJ')); ok('no ve alumnas de otras profes');
r = await T.req('/api/profe/fees'); assert.equal(r.status, 200); assert.ok(r.body.fees.length >= 1);
assert.ok(r.body.fees.every((f) => /Tela infantil/.test(f.description)));
assert.equal(r.body.fees[0].client_email, undefined); assert.equal(r.body.fees[0].has_proof, undefined); ok('ve sólo las cuotas de sus clases, sin datos de contacto ni comprobantes');
r = await T.req('/api/profe/fees?period=2026-13'); assert.equal(r.status, 400);
r = await T.req('/api/admin/summary'); assert.equal(r.status, 401); ok('la sesión de profe no abre el panel de la dueña');
r = await G.req('/api/profe/groups'); assert.equal(r.status, 401); ok('ni la sesión de una familia abre el panel de profes');
r = await T.req('/api/profe/auth/forgot-password', { method: 'POST', json: { email: 'nadie@example.com' } }); assert.equal(r.status, 200); ok('recuperación: respuesta genérica');
r = await admin.req(`/api/admin/teachers/${tati.id}/access`, { method: 'POST', json: { action: 'revoke' } }); assert.equal(r.status, 200);
r = await T.req('/api/profe/groups'); assert.equal(r.status, 401); ok('al quitarle el acceso se cierra su sesión');
r = await admin.req('/api/admin/catalog'); assert.ok(!JSON.stringify(r.body).includes('password_hash')); ok('el catálogo del panel no expone hashes');

console.log('\nTodo OK ✔');
await db.end();
