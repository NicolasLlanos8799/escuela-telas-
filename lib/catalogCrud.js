// ============================================
// lib/catalogCrud.js — alta/edición/baja de profes, clases, grupos y planes.
// Un solo CRUD dirigido por una tabla de especificación (columnas permitidas
// + validación), para no repetir cuatro veces lo mismo.
// ============================================
import { COMPONENT_LABELS, SHIFTS } from '@/lib/competition';
import { cleanTiers } from '@/lib/payroll';

class BadInput extends Error {
  constructor(message) { super(message); this.status = 400; }
}

const str = (max, { required = false, nullable = true } = {}) => (v, key) => {
  const s = String(v ?? '').trim().slice(0, max);
  if (!s) { if (required) throw new BadInput(`Falta ${key}.`); return nullable ? null : ''; }
  return s;
};
const int = ({ min = -Infinity, max = Infinity, nullable = false } = {}) => (v, key) => {
  if ((v === null || v === '' || v === undefined) && nullable) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new BadInput(`${key} inválido.`);
  return n;
};
const num = ({ min = 0 } = {}) => (v, key) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min) throw new BadInput(`${key} inválido.`);
  return Math.round(n * 100) / 100;
};
const pct = () => (v, key) => {
  if (v === null || v === '' || v === undefined) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new BadInput('El porcentaje tiene que estar entre 0 y 100.');
  return Math.round(n * 100) / 100;
};
const dateOrNull = () => (v, key) => {
  if (v === null || v === '' || v === undefined) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v)) || Number.isNaN(Date.parse(String(v)))) throw new BadInput(`${key} inválida.`);
  return String(v);
};
const bool = () => (v) => v === true || v === 'true';
const time = () => (v, key) => {
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(String(v))) throw new BadInput(`${key} inválido (usá HH:MM).`);
  return String(v).slice(0, 5);
};
const oneOf = (list) => (v, key) => {
  if (!list.includes(v)) throw new BadInput(`${key} inválido.`);
  return v;
};
const days = () => (v) => {
  const list = [...new Set((Array.isArray(v) ? v : []).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  if (!list.length) throw new BadInput('Elegí al menos un día.');
  return list.sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
};
const tiers = () => (v) => {
  const raw = Array.isArray(v) ? v : [];
  const clean = cleanTiers(raw);
  if (clean.length !== raw.length) throw new BadInput('Revisá los tramos: la cantidad de alumnas tiene que ser 1 o más y el porcentaje entre 0 y 100.');
  if (new Set(clean.map((t) => t.min)).size !== clean.length) throw new BadInput('Hay dos tramos con la misma cantidad de alumnas.');
  if (clean.length > 10) throw new BadInput('Máximo 10 tramos.');
  return JSON.stringify(clean);
};
const planItems = () => (v) => {
  const list = Array.isArray(v) ? v : [];
  const seen = new Set();
  const items = list.map((it) => {
    if (!COMPONENT_LABELS[it.component]) throw new BadInput('Componente de plan inválido.');
    if (seen.has(it.component)) throw new BadInput('Componente repetido en el plan.');
    seen.add(it.component);
    const count = Number(it.count);
    if (!Number.isInteger(count) || count < 1 || count > 6) throw new BadInput('Cantidad inválida en el plan.');
    return { component: it.component, count };
  });
  if (!items.length) throw new BadInput('El plan tiene que incluir al menos un componente.');
  return JSON.stringify(items);
};

export const ENTITIES = {
  discipline: {
    table: 'disciplines',
    fields: {
      title: str(60, { required: true }), tag: str(30), description: str(160, { required: true }), about: str(4000),
      active: bool(), sort_order: int({ min: -1000, max: 1000 }),
    },
    required: ['title', 'description'],
    inUse: `SELECT COUNT(*) AS n FROM programs WHERE discipline_id = $1`,
    inUseMessage: 'Tiene clases: pasalas a otra disciplina antes de eliminarla, o dejala oculta.',
  },
  teacher: {
    table: 'teachers',
    fields: { name: str(120, { required: true }), email: str(150), active: bool(), commission_percent: pct(), inscription_percent: pct(), commission_tiers: tiers() },
    required: ['name'],
    inUse: `SELECT (SELECT COUNT(*) FROM programs WHERE teacher_id = $1) + (SELECT COUNT(*) FROM enrollments WHERE teacher_id = $1) AS n`,
  },
  program: {
    table: 'programs',
    fields: {
      name: str(120, { required: true }), level_label: str(120), teacher_id: int({ min: 1, nullable: true }),
      kind: oneOf(['regular', 'competencia']), description: str(1000), min_age: int({ min: 0, max: 99, nullable: true }),
      max_age: int({ min: 0, max: 99, nullable: true }), active: bool(), sort_order: int({ min: -1000, max: 1000 }),
      starts_on: dateOrNull(), ends_on: dateOrNull(), enrollment_fee: num(), enrollment_opens_on: dateOrNull(), single_class_fee: num(),
      discipline_id: int({ min: 1, nullable: true }),
    },
    required: ['name'],
    inUse: `SELECT COUNT(*) AS n FROM enrollments WHERE program_id = $1`,
  },
  group: {
    table: 'class_groups',
    fields: {
      program_id: int({ min: 1 }), label: str(80), days: days(), start_time: time(), end_time: time(),
      capacity: int({ min: 1, max: 200 }), monthly_fee: num(), component: (v) => (v ? oneOf(Object.keys(COMPONENT_LABELS))(v, 'component') : null),
      shift: (v) => (v ? oneOf(SHIFTS)(v, 'grupo de horarios') : null),
      active: bool(), sort_order: int({ min: -1000, max: 1000 }),
    },
    required: ['program_id', 'days', 'start_time', 'end_time', 'capacity'],
    inUse: `SELECT COUNT(*) AS n FROM enrollment_groups WHERE group_id = $1`,
  },
  plan: {
    table: 'competition_plans',
    fields: {
      program_id: int({ min: 1 }), name: str(80, { required: true }), description: str(500), monthly_fee: num(),
      items: planItems(), all_shifts: bool(), active: bool(), sort_order: int({ min: -1000, max: 1000 }),
    },
    required: ['program_id', 'name', 'monthly_fee', 'items'],
    inUse: `SELECT COUNT(*) AS n FROM enrollments WHERE plan_id = $1`,
  },
};

/** "Aro aéreo" → "aro-aereo" (dirección de la página de la disciplina). */
export const slugify = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'disciplina';

/** Convierte el body en { columna: valor } validando cada campo. */
export function coerce(entity, input, { partial }) {
  const out = {};
  for (const [key, fn] of Object.entries(entity.fields)) {
    if (input[key] === undefined) {
      if (!partial && entity.required.includes(key)) throw new BadInput(`Falta ${key}.`);
      continue;
    }
    out[key] = fn(input[key], key);
  }
  if (out.starts_on && out.ends_on && out.ends_on < out.starts_on) throw new BadInput('La clase tiene que terminar después de empezar.');
  if (Boolean(out.starts_on) !== Boolean(out.ends_on) && 'starts_on' in out && 'ends_on' in out) throw new BadInput('Cargá la fecha de inicio y la de fin, o dejá las dos vacías.');
  if (out.start_time && out.end_time && out.end_time <= out.start_time) throw new BadInput('La clase tiene que terminar después de empezar.');
  return out;
}
