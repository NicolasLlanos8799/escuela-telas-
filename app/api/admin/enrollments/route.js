// POST → la escuela inscribe a una alumna a mano (por teléfono, en persona, WhatsApp…).
// Body: {
//   clientId | client: { name, email?, phone? },     la familia (existente o nueva, sin contraseña)
//   studentId | student: { …datos de la alumna… },
//   selections: [{ groupId } | { planId, groupIds }],
//   force?       pasarse del cupo y de la edad
//   approve?     competencia entra directo como activa (default true)
//   notify?      avisar a la familia por email (default true)
//   invite?      mandar enlace para crear contraseña (default: sí si la familia es nueva y tiene email)
//   year?        año de la inscripción (por defecto el vigente; admite el de renovación)
// }
import { query, transact } from '@/lib/db';
import { getSettings, baseUrl } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { enrollStudent, EnrollError } from '@/lib/enroll';
import { validateStudent } from '@/lib/students';
import { insertStudent } from '@/lib/studentOps';
import { generateToken } from '@/lib/clientAuth';
import { sendEnrollmentEmail, sendInviteEmail } from '@/lib/emails';
import { withAdmin, ok } from '@/lib/api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const POST = withAdmin(async (request) => {
  const body = await request.json().catch(() => ({}));
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const year = body.year != null ? Number(body.year) : Number(settings.enrollment_year);
  if (![Number(settings.enrollment_year), Number(settings.renewal_year)].includes(year)) throw new EnrollError('Año inválido.');

  const result = await transact(async (tx) => {
    // 1) familia
    let client;
    let createdClient = false;
    if (body.clientId) {
      const { rows } = await tx.query('SELECT * FROM clients WHERE id = $1 FOR UPDATE', [Number(body.clientId)]);
      client = rows[0];
      if (!client) throw new EnrollError('Familia no encontrada.', 404);
    } else {
      const name = String(body.client?.name || '').trim().slice(0, 150);
      const email = String(body.client?.email || '').trim().toLowerCase() || null;
      if (!name) throw new EnrollError('Cargá el nombre de la familia.', 400, { client_name: 'Falta el nombre.' });
      if (email && !EMAIL_RE.test(email)) throw new EnrollError('El email de la familia no parece válido.', 400, { client_email: 'Email inválido.' });
      if (email) {
        const { rows } = await tx.query('SELECT id FROM clients WHERE lower(email) = $1', [email]);
        if (rows[0]) throw new EnrollError('Ya hay una familia con ese email: buscala y elegila en la lista.', 409, { client_email: 'Email ya registrado.' });
      }
      const { rows } = await tx.query(
        `INSERT INTO clients (name, email, phone) VALUES ($1, $2, $3) RETURNING *`,
        [name, email, String(body.client?.phone || '').trim().slice(0, 50) || null]
      );
      client = rows[0];
      createdClient = true;
    }

    // 2) alumna
    let student;
    if (body.studentId) {
      const { rows } = await tx.query('SELECT * FROM students WHERE id = $1 AND client_id = $2 FOR UPDATE', [Number(body.studentId), client.id]);
      student = rows[0];
      if (!student) throw new EnrollError('Esa alumna no pertenece a la familia elegida.', 404);
    } else {
      student = await insertStudent(tx, client.id, validateStudent(body.student || {}, today), { termsAccepted: false });
    }

    // 3) inscripciones
    const enrollments = await enrollStudent(tx, {
      student, selections: body.selections, settings, today,
      options: { admin: true, force: body.force === true, autoApprove: body.approve !== false, year },
    });
    return { client, student, enrollments, createdClient };
  });

  // 4) avisos y acceso de la familia (fuera de la transacción)
  const { client, student, enrollments } = result;
  const studentName = `${student.first_name} ${student.last_name}`;
  let inviteLink = null;
  let emailSent = false;
  if (client.email && body.notify !== false) {
    const mail = await sendEnrollmentEmail(settings, {
      to: client.email, clientName: client.name.split(' ')[0], studentName, enrollments,
      docsMissing: [!student.dni_file_id && 'la foto del DNI', !student.medical_file_id && 'el certificado médico'].filter(Boolean),
    });
    emailSent = Boolean(mail?.ok);
  }
  // Un enlace nuevo anula el anterior: sólo se manda al crear la familia o si la escuela lo pide.
  const wantInvite = body.invite === true || (body.invite !== false && result.createdClient);
  if (!client.password_hash && client.email && wantInvite) {
    const { token, tokenHash } = generateToken();
    await query(`UPDATE clients SET reset_token = $1, reset_expires = now() + interval '7 days' WHERE id = $2`, [tokenHash, client.id]);
    inviteLink = `${baseUrl()}/account/reset?token=${token}`;
    await sendInviteEmail(settings, { to: client.email, name: client.name.split(' ')[0], url: inviteLink, kind: 'client' });
  }

  return ok({
    client: { id: client.id, name: client.name, created: result.createdClient },
    student: { id: student.id, name: studentName },
    enrollments: enrollments.map((e) => ({ id: e.id, label: e.label, status: e.status })),
    emailSent,
    inviteLink,
  }, 201);
});
