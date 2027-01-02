// Lógica común de las rutas de asistencia (profe y dueña). `teacher` = null en el panel de la dueña.
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { loadSheet, saveSheet, groupInfo, programStats, AttendanceError } from '@/lib/attendanceOps';
import { belowMin } from '@/lib/attendance';
import { notifyOwner } from '@/lib/notify';
import { ok, fail } from '@/lib/api';

async function ctxOf() {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  return { settings, today, year: Number(today.slice(0, 4)), min: Number(settings.attendance_min_percent ?? 80) };
}
async function assertMine(groupId, teacher) {
  if (!teacher) return;
  const g = await groupInfo({ query }, groupId);
  if (g.teacher_id !== teacher.id) throw new AttendanceError('Ese grupo no es tuyo.', 403);
}

export async function getSheet(request, teacher) {
  const sp = new URL(request.url).searchParams;
  const groupId = Number(sp.get('group_id'));
  if (!Number.isInteger(groupId)) return fail('Elegí un grupo.');
  const c = await ctxOf();
  const date = sp.get('date') || c.today;
  await assertMine(groupId, teacher);
  return ok(await loadSheet({ query }, groupId, date, { year: c.year, min: c.min, settings: c.settings }));
}

export async function postSheet(request, teacher) {
  const body = await request.json().catch(() => ({}));
  const groupId = Number(body.group_id);
  if (!Number.isInteger(groupId)) return fail('Elegí un grupo.');
  const c = await ctxOf();
  await assertMine(groupId, teacher);
  const g = await groupInfo({ query }, groupId);
  const ids = (Array.isArray(body.marks) ? body.marks : []).map((m) => Number(m.student_id));
  const before = g.kind === 'competencia' ? await programStats({ query }, g.program_id, ids, c.year) : null;

  await transact((tx) => saveSheet(tx, { groupId, date: body.date, status: body.status === 'cancelled' ? 'cancelled' : 'held', note: body.note, marks: body.marks, teacherId: teacher?.id ?? null, admin: !teacher, today: c.today, year: c.year }));

  // Competencia: avisar a la dueña si alguien cae por debajo del mínimo (sólo al cruzarlo).
  if (before) {
    try {
      const after = await programStats({ query }, g.program_id, ids, c.year);
      const { rows: names } = await query('SELECT id, first_name, last_name FROM students WHERE id = ANY($1::int[])', [ids]);
      const crossed = names.filter((s) => {
        const b = before.get(s.id); const a = after.get(s.id);
        return a && a.held >= 3 && belowMin(a.percent, c.min) && !belowMin(b?.percent, c.min);
      });
      if (crossed.length) {
        await notifyOwner(c.settings, {
          subject: `Asistencia bajo el ${c.min} % en ${g.program_name}`,
          title: `Asistencia bajo el ${c.min} %`,
          paragraphs: [`En ${g.program_name} las siguientes alumnas quedaron por debajo del mínimo de asistencia (${c.min} %):`],
          rows: crossed.map((s) => [`${s.first_name} ${s.last_name}`, `${after.get(s.id).percent} % (${after.get(s.id).present}/${after.get(s.id).held} clases)`]),
          path: '/admin/asistencia',
          push: { title: `Asistencia bajo el ${c.min} %`, body: crossed.map((s) => `${s.first_name} ${s.last_name}`).join(', ').slice(0, 160), tag: 'asistencia' },
        });
      }
    } catch (err) { console.warn('[asistencia] aviso:', err.message); }
  }
  return ok({ saved: true });
}
