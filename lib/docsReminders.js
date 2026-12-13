// Recordatorio diario de documentación faltante (certificado médico, y DNI si lo tiene).
// Se manda la primera vez al día siguiente de la inscripción y luego cada 3 días,
// hasta que la suban. Una sola comunicación por familia.
import { query } from '@/lib/db';
import { sendDocsReminderEmail } from '@/lib/emails';
import { sendPushToClients } from '@/lib/clientPush';

export async function sendDocsReminders(settings) {
  const { rows } = await query(
    `SELECT s.id, s.first_name || ' ' || s.last_name AS student_name,
            (s.medical_file_id IS NULL) AS no_medical, (s.dni IS NOT NULL AND s.dni_file_id IS NULL) AS no_dni,
            c.id AS client_id, c.email, c.name, c.notify_email_enabled
       FROM students s JOIN clients c ON c.id = s.client_id
      WHERE c.active = true
        AND (s.medical_file_id IS NULL OR (s.dni IS NOT NULL AND s.dni_file_id IS NULL))
        AND EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.status IN ('active', 'pending'))
        AND ((s.docs_reminded_at IS NULL AND s.created_at <= now() - interval '1 day')
          OR s.docs_reminded_at <= now() - interval '3 days')
      ORDER BY c.id, s.id`
  );
  const byClient = new Map();
  for (const r of rows) {
    if (!byClient.has(r.client_id)) byClient.set(r.client_id, []);
    byClient.get(r.client_id).push(r);
  }
  let families = 0;
  for (const [clientId, list] of byClient) {
    const items = list.map((r) => ({ studentName: r.student_name, missing: [r.no_medical && 'certificado médico', r.no_dni && 'foto del DNI'].filter(Boolean) }));
    let sent = false;
    if (list[0].notify_email_enabled !== false && list[0].email) {
      const r = await sendDocsReminderEmail(settings, { to: list[0].email, clientName: String(list[0].name || '').split(' ')[0], items }).catch(() => null);
      sent = !!(r && r.ok !== false);
    }
    const p = await sendPushToClients([clientId], { title: 'Falta documentación', body: items.map((i) => `${i.studentName}: ${i.missing.join(' y ')}`).join(' · '), url: '/account/alumnas', tag: 'docs' }).catch(() => ({ sent: 0 }));
    if (sent || p.sent > 0 || !list[0].email) {
      await query('UPDATE students SET docs_reminded_at = now() WHERE id = ANY($1::int[])', [list.map((r) => r.id)]);
      families++;
    }
  }
  return families;
}
