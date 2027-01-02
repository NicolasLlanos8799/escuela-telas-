// ============================================
// lib/attendanceOps.js — asistencia (base de datos). La usan el panel de profes y el de la dueña.
// ============================================
import { summarize, belowMin, ATT_STATUS } from '@/lib/attendance';
import { formatSchedule, parseDate } from '@/lib/dates';
import { feeStatusOn } from '@/lib/fees';

export class AttendanceError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const seasonOrYear = `(cp.starts_on IS NOT NULL OR EXTRACT(YEAR FROM cs.session_date)::int = $YEAR)`;

/** Alumnas inscriptas (activas o pendientes) en un grupo. */
async function rosterOf(db, groupId, year) {
  const { rows } = await db.query(
    `SELECT s.id AS student_id, s.last_name, s.first_name, e.status
       FROM enrollment_groups eg
       JOIN enrollments e ON e.id = eg.enrollment_id AND e.status IN ('active','pending')
            AND (e.year = $2 OR EXISTS (SELECT 1 FROM class_groups cg JOIN programs cp ON cp.id = cg.program_id WHERE cg.id = eg.group_id AND cp.starts_on IS NOT NULL))
       JOIN students s ON s.id = e.student_id
      WHERE eg.group_id = $1 ORDER BY s.last_name, s.first_name`,
    [groupId, year]
  );
  return rows;
}

/** Asistencia por alumna dentro de una clase (todos los grupos del programa): Map(student_id → resumen). */
export async function programStats(db, programId, studentIds, year) {
  if (!studentIds.length) return new Map();
  const { rows } = await db.query(
    `SELECT a.student_id, a.status
       FROM attendance a
       JOIN class_sessions cs ON cs.id = a.session_id AND cs.status = 'held'
       JOIN class_groups g ON g.id = cs.group_id
       JOIN programs cp ON cp.id = g.program_id
      WHERE g.program_id = $1 AND a.student_id = ANY($2::int[]) AND ${seasonOrYear.replace('$YEAR', '$3')}`,
    [programId, studentIds, year]
  );
  const by = new Map();
  for (const r of rows) { if (!by.has(r.student_id)) by.set(r.student_id, []); by.get(r.student_id).push(r.status); }
  return new Map(studentIds.map((id) => [id, summarize(by.get(id) || [])]));
}

export async function groupInfo(db, groupId) {
  const { rows } = await db.query(
    `SELECT g.*, p.name AS program_name, p.kind, p.teacher_id, t.name AS teacher_name
       FROM class_groups g JOIN programs p ON p.id = g.program_id LEFT JOIN teachers t ON t.id = p.teacher_id WHERE g.id = $1`,
    [groupId]
  );
  if (!rows[0]) throw new AttendanceError('Grupo no encontrado.', 404);
  return rows[0];
}

/**
 * Alumnas que no pueden ingresar a la clase en la fecha `date`: tienen una cuota impaga pasada
 * del plazo (día 30). Se mira por alumna y clase, no por inscripción: al renovar el año se crea
 * una inscripción nueva y la deuda queda en la anterior.
 */
async function blockedStudents(db, programId, studentIds, settings, date) {
  if (!studentIds.length) return new Set();
  const { rows } = await db.query(
    `SELECT f.student_id, f.amount, f.due_date, f.status
       FROM fees f JOIN enrollments e ON e.id = f.enrollment_id
      WHERE e.program_id = $1 AND f.student_id = ANY($2::int[]) AND f.status = 'pending'`,
    [programId, studentIds]
  );
  return new Set(rows.filter((f) => feeStatusOn(f, settings, date).blocked).map((f) => f.student_id));
}

/** Planilla de un grupo para un día: alumnas, marca de ese día y su porcentaje acumulado. */
export async function loadSheet(db, groupId, date, { year, min, settings }) {
  const g = await groupInfo(db, groupId);
  const roster = await rosterOf(db, groupId, year);
  const { rows: [session] } = await db.query('SELECT * FROM class_sessions WHERE group_id = $1 AND session_date = $2', [groupId, date]);
  const { rows: marks } = session ? await db.query('SELECT student_id, status FROM attendance WHERE session_id = $1', [session.id]) : { rows: [] };
  const markOf = new Map(marks.map((m) => [m.student_id, m.status]));
  const stats = await programStats(db, g.program_id, roster.map((r) => r.student_id), year);
  const blocked = await blockedStudents(db, g.program_id, roster.map((r) => r.student_id), settings, date);
  const dow = parseDate(date).getUTCDay();
  return {
    group: { id: g.id, label: g.label, program_name: g.program_name, kind: g.kind, component: g.component, teacher_name: g.teacher_name, schedule: formatSchedule(g.days, g.start_time, g.end_time) },
    date, scheduled: g.days.includes(dow), min,
    session: session ? { status: session.status, note: session.note } : null,
    students: roster.map((r) => {
      const st = stats.get(r.student_id);
      return { student_id: r.student_id, name: `${r.last_name}, ${r.first_name}`, pending: r.status === 'pending', blocked: blocked.has(r.student_id), status: markOf.get(r.student_id) || null, ...st, below: g.kind === 'competencia' && belowMin(st.percent, min) };
    }),
  };
}

/**
 * Guarda la lista de un día. status 'held' (con marcas) o 'cancelled' (clase suspendida: no cuenta).
 * Las alumnas sin marca quedan ausentes. Devuelve el grupo para avisos.
 */
export async function saveSheet(tx, { groupId, date, status, note, marks, teacherId = null, admin = false, today, year }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new AttendanceError('Elegí una fecha válida.');
  if (date > today) throw new AttendanceError('No se puede tomar lista de un día que todavía no llegó.');
  if (!['held', 'cancelled'].includes(status)) throw new AttendanceError('Estado inválido.');
  const g = await groupInfo(tx, groupId);
  const cleanNote = String(note || '').trim().slice(0, 300) || null;
  const { rows: [s] } = await tx.query(
    `INSERT INTO class_sessions (group_id, session_date, status, note, taken_by_teacher_id, taken_by_admin)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (group_id, session_date) DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note,
       taken_by_teacher_id = EXCLUDED.taken_by_teacher_id, taken_by_admin = EXCLUDED.taken_by_admin, updated_at = now()
     RETURNING id`,
    [groupId, date, status, cleanNote, teacherId, admin]
  );
  await tx.query('DELETE FROM attendance WHERE session_id = $1', [s.id]);
  if (status === 'held') {
    const roster = await rosterOf(tx, groupId, year);
    const given = new Map((Array.isArray(marks) ? marks : []).map((m) => [Number(m.student_id), m.status]));
    for (const r of roster) {
      const st = given.get(r.student_id);
      await tx.query('INSERT INTO attendance (session_id, student_id, status) VALUES ($1, $2, $3)', [s.id, r.student_id, ATT_STATUS.includes(st) ? st : 'absent']);
    }
  }
  return g;
}

/** Resumen de todas las clases: porcentaje de cada alumna (para la dueña). */
export async function report(db, { year, min }) {
  const { rows: roster } = await db.query(
    `SELECT p.id AS program_id, p.name AS program_name, p.kind, p.sort_order, t.name AS teacher_name,
            s.id AS student_id, s.last_name, s.first_name, g.label, g.component
       FROM enrollment_groups eg
       JOIN enrollments e ON e.id = eg.enrollment_id AND e.status IN ('active','pending') AND (e.year = $1 OR EXISTS (SELECT 1 FROM programs pp WHERE pp.id = e.program_id AND pp.starts_on IS NOT NULL))
       JOIN class_groups g ON g.id = eg.group_id
       JOIN programs p ON p.id = g.program_id AND p.active = true
       JOIN students s ON s.id = e.student_id
       LEFT JOIN teachers t ON t.id = p.teacher_id
      ORDER BY p.sort_order, p.id, s.last_name, s.first_name`,
    [year]
  );
  const { rows: marks } = await db.query(
    `SELECT g.program_id, a.student_id, a.status
       FROM attendance a JOIN class_sessions cs ON cs.id = a.session_id AND cs.status = 'held'
       JOIN class_groups g ON g.id = cs.group_id JOIN programs cp ON cp.id = g.program_id
      WHERE ${seasonOrYear.replace('$YEAR', '$1')}`,
    [year]
  );
  const marksBy = new Map();
  for (const m of marks) { const k = `${m.program_id}:${m.student_id}`; if (!marksBy.has(k)) marksBy.set(k, []); marksBy.get(k).push(m.status); }
  const programs = new Map();
  for (const r of roster) {
    if (!programs.has(r.program_id)) programs.set(r.program_id, { id: r.program_id, name: r.program_name, kind: r.kind, teacher_name: r.teacher_name, students: new Map() });
    const p = programs.get(r.program_id);
    const label = [r.component, r.label].filter(Boolean).join(' · ');
    if (!p.students.has(r.student_id)) {
      const st = summarize(marksBy.get(`${r.program_id}:${r.student_id}`) || []);
      p.students.set(r.student_id, { student_id: r.student_id, name: `${r.last_name}, ${r.first_name}`, groups: [], ...st, below: r.kind === 'competencia' && belowMin(st.percent, min) });
    }
    if (label) p.students.get(r.student_id).groups.push(label);
  }
  return [...programs.values()].map((p) => ({ ...p, students: [...p.students.values()] }));
}
