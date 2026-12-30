// Carga el catálogo inicial de la escuela (profes, clases, grupos y planes de competencia)
// con los horarios y cupos acordados. NO pisa nada: si ya hay clases, no hace nada.
// Las cuotas quedan en $0 → completarlas en el panel (Clases y grupos) antes de abrir inscripciones.
// Uso: npm run db:seed
require('dotenv').config({ path: ['.env.local', '.env'] });
const { Client } = require('pg');

const L_M = [1, 3], M_J = [2, 4], MI_V = [3, 5], VIE = [5];

const PROGRAMS = [
  { name: 'Tela baby', level: 'Multinivel', teacher: 'Yamila Noriega', groups: [
    { days: L_M, from: '18:30', to: '19:30', cap: 12 } ] },
  { name: 'Tela infantil', level: 'Multinivel', teacher: 'Tati Argüello', groups: [
    { label: 'Grupo 1', days: L_M, from: '18:00', to: '19:30', cap: 16 },
    { label: 'Grupo 2', days: L_M, from: '19:30', to: '21:00', cap: 16 },
    { label: 'Grupo 3', days: M_J, from: '18:30', to: '20:00', cap: 16 } ] },
  { name: 'Tela juvenil/adulto', level: 'Nivel intermedio y avanzado', teacher: 'Sheila Garavelli', groups: [
    { label: 'Grupo 1', days: L_M, from: '16:30', to: '18:30', cap: 16 },
    { label: 'Grupo 2', days: M_J, from: '19:00', to: '21:00', cap: 16 } ] },
  { name: 'Tela y cuerda juvenil/adulto', level: 'Multinivel', teacher: 'Luciana Palladino', groups: [
    { days: L_M, from: '10:00', to: '11:30', cap: 16 } ] },
  { name: 'Flexibilidad', level: 'Multinivel', teacher: 'Rocío González', groups: [
    { days: MI_V, from: '18:30', to: '20:00', cap: 10 } ] },
];

const COMPETENCIA = {
  name: 'Competencia', level: 'Exclusivo para el equipo de competencia', teacher: 'Sheila Garavelli',
  description: 'Exclusivo para el equipo de competencia. La inscripción queda pendiente hasta que la profe la confirme.',
  // Grupo 1 = Violeta = turno tarde · Grupo 2 = Naranja = turno noche: cada uno fija los horarios de todo el plan.
  groups: [
    { c: 'entrenamiento', shift: 'naranja', days: L_M, from: '18:30', to: '20:30' },
    { c: 'entrenamiento', shift: 'violeta', days: M_J, from: '16:30', to: '18:30' },
    { c: 'preparacion_fisica', shift: 'naranja', days: L_M, from: '20:30', to: '21:30' },
    { c: 'preparacion_fisica', shift: 'violeta', days: M_J, from: '15:30', to: '16:30' },
    { c: 'tecnica', shift: 'naranja', days: M_J, from: '19:00', to: '21:00' },
    { c: 'tecnica', shift: 'violeta', days: L_M, from: '16:30', to: '18:30' },
    { c: 'practica_libre', shift: 'violeta', days: VIE, from: '16:30', to: '18:30' },
    { c: 'practica_libre', shift: 'naranja', days: VIE, from: '18:30', to: '20:30' },
  ],
  // [nombre, descripción, componentes, acceso libre a los dos grupos]
  plans: [
    ['Básico', 'Armado de secuencia ×2 (2 veces 2 horas) · 4 horas semanales', ['entrenamiento'], false],
    ['Amateur', 'Armado de secuencia + entrenamiento abierto ×3 (2 veces 2 horas + 1 día de práctica) · 6 horas semanales', ['entrenamiento', 'practica_libre'], false],
    ['Premium', 'Armado de secuencia + entrenamiento abierto + entrenamiento de fuerza ×3 (2 veces 3 horas + 1 día de práctica) · 8 horas semanales', ['entrenamiento', 'practica_libre', 'preparacion_fisica'], false],
    ['Premium Pro', 'Armado de secuencia + entrenamiento abierto + fuerza + técnica ×4 (2 veces 3 horas + 2 veces 2 horas) · 10 horas semanales', ['entrenamiento', 'practica_libre', 'preparacion_fisica', 'tecnica'], false],
    ['Libre', 'Libre acceso ×5 · hasta 24 horas semanales. Incluye todos los horarios de Competencia, en los dos turnos. No incluye clases de otras profes ni de otras disciplinas (Tela infantil, Tela juvenil, Flexibilidad…): esas se contratan aparte.', ['entrenamiento', 'practica_libre', 'preparacion_fisica', 'tecnica'], true],
  ],
};

(async () => {
  if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL.');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL);
  const db = new Client({ connectionString: process.env.DATABASE_URL, ssl: local ? false : { rejectUnauthorized: false } });
  await db.connect();
  try {
    const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM programs');
    if (rows[0].n > 0) { console.log('Ya hay clases cargadas: no se toca nada.'); return; }
    await db.query('BEGIN');
    const teachers = {};
    const teacher = async (name) => (teachers[name] ||= (await db.query('INSERT INTO teachers (name) VALUES ($1) RETURNING id', [name])).rows[0].id);

    let order = 0;
    for (const p of [...PROGRAMS, { ...COMPETENCIA, kind: 'competencia' }]) {
      const { rows: [prog] } = await db.query(
        `INSERT INTO programs (name, level_label, teacher_id, kind, description, sort_order) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [p.name, p.level, await teacher(p.teacher), p.kind || 'regular', p.description || null, order++]
      );
      let g = 0;
      for (const grp of p.groups) {
        await db.query(
          `INSERT INTO class_groups (program_id, label, days, start_time, end_time, capacity, component, shift, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [prog.id, grp.label || (grp.shift ? (grp.shift === 'violeta' ? 'Grupo 1' : 'Grupo 2') : null), grp.days, grp.from, grp.to, grp.cap || (grp.shift ? 45 : 16), grp.c || null, grp.shift || null, g++]
        );
      }
      let o = 0;
      for (const [name, description, comps, allShifts] of p.plans || []) {
        await db.query(
          `INSERT INTO competition_plans (program_id, name, description, items, all_shifts, sort_order) VALUES ($1,$2,$3,$4,$5,$6)`,
          [prog.id, name, description, JSON.stringify(comps.map((component) => ({ component, count: 1 }))), allShifts, o++]
        );
      }
    }
    // Cada clase se muestra en su disciplina de la web
    await db.query(`UPDATE programs SET discipline_id = (SELECT id FROM disciplines WHERE slug = CASE
      WHEN kind = 'competencia' THEN 'competencia'
      WHEN lower(name) LIKE '%cuerda%' THEN 'tela-y-cuerda'
      WHEN lower(name) LIKE 'tela%' THEN 'telas'
      WHEN lower(name) LIKE 'flexib%' THEN 'flexibilidad'
    END)`);
    await db.query('COMMIT');
    console.log('✔ Catálogo cargado: 5 clases + competencia, 5 profes. Falta cargar las cuotas en el panel.');
  } catch (e) {
    await db.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    await db.end();
  }
})().catch((e) => { console.error('✖', e.message); process.exit(1); });
