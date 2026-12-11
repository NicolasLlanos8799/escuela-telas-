// GET  → mis alumnas con sus inscripciones y estado de documentos
// POST → inscripción (multipart): datos de la alumna (o studentId existente),
//        clases elegidas y, opcionalmente, DNI y certificado médico.
//        Todo en una transacción: si algo falla (cupo, horarios) no queda nada a medias.
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { enrollStudent, EnrollError } from '@/lib/enroll';
import { validateStudent, ValidationError } from '@/lib/students';
import { readUpload, saveFile } from '@/lib/files';
import { sendEnrollmentEmail } from '@/lib/emails';
import { notifyOwner } from '@/lib/notify';
import { sendPushToClient } from '@/lib/clientPush';
import { withClient, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function listStudents(clientId) {
  const { rows: students } = await query(
    `SELECT id, first_name, last_name, dni, birth_date, phone, email, docs_status, docs_note,
            (dni_file_id IS NOT NULL) AS has_dni, (medical_file_id IS NOT NULL) AS has_medical
       FROM students WHERE client_id = $1 ORDER BY created_at`,
    [clientId]
  );
  if (!students.length) return [];
  const { rows: enrollments } = await query(
    `SELECT e.id, e.student_id, e.year, e.kind, e.program_id, e.label, e.monthly_fee, e.status, e.baja_at, e.enrolled_at,
            COALESCE(t.name, '') AS teacher_name,
            (SELECT json_agg(json_build_object('id', g.id, 'schedule_days', g.days, 'start', g.start_time, 'end', g.end_time, 'component', g.component)
                             ORDER BY g.start_time)
               FROM enrollment_groups eg JOIN class_groups g ON g.id = eg.group_id WHERE eg.enrollment_id = e.id) AS groups
       FROM enrollments e LEFT JOIN teachers t ON t.id = e.teacher_id
      WHERE e.student_id = ANY($1::int[]) ORDER BY e.enrolled_at DESC`,
    [students.map((s) => s.id)]
  );
  return students.map((s) => ({ ...s, enrollments: enrollments.filter((e) => e.student_id === s.id) }));
}

export const GET = withClient(async (request, ctx, client) => ok({ students: await listStudents(client.id) }));

export const POST = withClient(async (request, ctx, client) => {
  const form = await request.formData();
  let payload;
  try {
    payload = JSON.parse(String(form.get('data') || '{}'));
  } catch {
    return fail('Datos inválidos.');
  }

  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  if (!settings.enrollment_open) return fail('Las inscripciones están cerradas por el momento.', 409);
  if (!Array.isArray(payload.selections) || !payload.selections.length) return fail('Elegí al menos una clase.');

  // Archivos: se validan antes de abrir la transacción.
  const dni = await readUpload(form.get('dni'), 'La foto del DNI');
  const medical = await readUpload(form.get('certificado'), 'El certificado médico');

  const result = await transact(async (tx) => {
    let student;
    let isNew = false;
    if (payload.studentId) {
      const { rows } = await tx.query('SELECT * FROM students WHERE id = $1 AND client_id = $2 FOR UPDATE', [Number(payload.studentId), client.id]);
      student = rows[0];
      if (!student) throw new EnrollError('Alumna no encontrada.', 404);
    } else {
      const s = validateStudent(payload.student || {}, today);
      if (!payload.student?.accept_terms) throw new ValidationError('Tenés que aceptar las condiciones para inscribirte.', { accept_terms: 'Aceptá las condiciones.' });
      if (settings.require_docs && (!dni || !medical)) throw new ValidationError('Para inscribirte tenés que subir la foto del DNI y el certificado médico.', { files: 'Subí el DNI y el certificado médico.' });
      try {
        const { rows } = await tx.query(
          `INSERT INTO students (client_id, first_name, last_name, dni, birth_date, phone, email, address, health_insurance,
                                 emergency_name, emergency_phone, medical_notes, guardian_name, guardian_dni, guardian_phone,
                                 image_consent, terms_accepted_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, now()) RETURNING *`,
          [client.id, s.first_name, s.last_name, s.dni, s.birth_date, s.phone, s.email, s.address, s.health_insurance,
           s.emergency_name, s.emergency_phone, s.medical_notes, s.guardian_name, s.guardian_dni, s.guardian_phone, s.image_consent]
        );
        student = rows[0];
        isNew = true;
      } catch (err) {
        if (err.code === '23505') throw new ValidationError('Ya hay una alumna inscripta con ese DNI. Si es un error, escribinos.', { dni: 'DNI ya registrado.' });
        throw err;
      }
    }

    // Documentos (en alumnas nuevas, o al sumar clases si faltaban)
    const sets = [];
    const params = [student.id];
    if (dni) { params.push(await saveFile(tx, dni)); sets.push(`dni_file_id = $${params.length}`); }
    if (medical) { params.push(await saveFile(tx, medical)); sets.push(`medical_file_id = $${params.length}`); }
    if (sets.length) {
      await tx.query(`UPDATE students SET ${sets.join(', ')}, docs_status = 'pendiente', updated_at = now() WHERE id = $1`, params);
    }
    const hasDni = Boolean(dni) || Boolean(student.dni_file_id);
    const hasMedical = Boolean(medical) || Boolean(student.medical_file_id);

    const enrollments = await enrollStudent(tx, { student, selections: payload.selections, settings, today });
    return { student, enrollments, isNew, docsMissing: [!hasDni && 'la foto del DNI', !hasMedical && 'el certificado médico'].filter(Boolean) };
  });

  // Avisos (fuera de la transacción: ningún fallo de email/push debe deshacer la inscripción)
  const studentName = `${result.student.first_name} ${result.student.last_name}`;
  const pending = result.enrollments.some((e) => e.status === 'pending');
  await Promise.allSettled([
    sendEnrollmentEmail(settings, { to: client.email, clientName: client.name.split(' ')[0], studentName, enrollments: result.enrollments, docsMissing: result.docsMissing }),
    notifyOwner(settings, {
      subject: `${pending ? 'Solicitud de competencia' : 'Nueva inscripción'}: ${studentName}`,
      title: pending ? 'Nueva solicitud para competencia' : 'Nueva inscripción',
      paragraphs: [`${studentName} se inscribió desde la web.`, result.docsMissing.length ? `Documentación pendiente: ${result.docsMissing.join(' y ')}.` : 'Subió toda la documentación.'],
      rows: result.enrollments.map((e) => [e.status === 'pending' ? 'Pendiente de aprobación' : 'Inscripta', e.label]),
      path: `/admin/alumnas?id=${result.student.id}`,
      push: { title: pending ? 'Solicitud de competencia' : 'Nueva inscripción', body: `${studentName} — ${result.enrollments.map((e) => e.label).join(' · ')}`.slice(0, 160), tag: 'inscripcion' },
    }),
  ]);

  return ok({
    student: { id: result.student.id, name: studentName },
    enrollments: result.enrollments.map((e) => ({ id: e.id, label: e.label, status: e.status })),
    docsMissing: result.docsMissing,
  }, 201);
});
