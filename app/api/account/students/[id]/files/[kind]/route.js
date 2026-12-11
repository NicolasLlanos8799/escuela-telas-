// GET  → descarga el DNI o certificado de MI alumna
// POST → sube/reemplaza el archivo (multipart, campo `file`); vuelve a "pendiente de revisión"
import { query, transact } from '@/lib/db';
import { readUpload, saveFile, deleteFile, fileResponse } from '@/lib/files';
import { withClient, ok, fail } from '@/lib/api';
import { notifyOwner } from '@/lib/notify';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

const COLUMN = { dni: 'dni_file_id', certificado: 'medical_file_id' };
const LABEL = { dni: 'DNI', certificado: 'certificado médico' };

async function ownStudent(clientId, ctx) {
  const { id, kind } = await ctx.params;
  if (!COLUMN[kind]) return {};
  const { rows } = await query('SELECT * FROM students WHERE id = $1 AND client_id = $2', [Number(id), clientId]);
  return { student: rows[0], kind };
}

export const GET = withClient(async (request, ctx, client) => {
  const { student, kind } = await ownStudent(client.id, ctx);
  if (!student) return fail('No encontrado', 404);
  const fileId = student[COLUMN[kind]];
  if (!fileId) return fail('Todavía no hay archivo cargado.', 404);
  const { rows } = await query('SELECT * FROM files WHERE id = $1', [fileId]);
  return rows[0] ? fileResponse(rows[0]) : fail('No encontrado', 404);
});

export const POST = withClient(async (request, ctx, client) => {
  const { student, kind } = await ownStudent(client.id, ctx);
  if (!student) return fail('No encontrado', 404);
  const form = await request.formData();
  const upload = await readUpload(form.get('file'), `El ${LABEL[kind]}`);
  if (!upload) return fail('Elegí un archivo.');

  await transact(async (tx) => {
    const newId = await saveFile(tx, upload);
    await tx.query(
      `UPDATE students SET ${COLUMN[kind]} = $2, docs_status = 'pendiente', docs_note = NULL, updated_at = now() WHERE id = $1`,
      [student.id, newId]
    );
    await deleteFile(tx, student[COLUMN[kind]]);
  });

  const settings = await getSettings();
  await notifyOwner(settings, {
    subject: `Documentación nueva: ${student.first_name} ${student.last_name}`,
    title: 'Documentación para revisar',
    paragraphs: [`${student.first_name} ${student.last_name} subió su ${LABEL[kind]}.`],
    path: `/admin/alumnas?id=${student.id}`,
    push: { title: 'Documentación para revisar', body: `${student.first_name} ${student.last_name}: ${LABEL[kind]}`, tag: 'docs' },
  });
  return ok();
});
