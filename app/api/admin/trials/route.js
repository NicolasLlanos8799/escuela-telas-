// GET ?status=review|pending|paid|attended|cancelled|upcoming → clases de prueba reservadas.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request) => {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const status = new URL(request.url).searchParams.get('status') || '';

  const { rows } = await query(
    `SELECT t.id, t.label, t.class_date::text AS class_date, t.full_name, t.email, t.phone, t.birth_date::text AS birth_date,
            t.guardian_name, t.notes, t.amount, t.status, t.paid_method, t.note, t.paid_at, t.created_at,
            (t.proof_file_id IS NOT NULL) AS has_proof, (t.client_id IS NOT NULL) AS has_account,
            t.credit_enrollment_id, t.credit_amount, t.kind, t.inscription_amount, COALESCE(tc.name, '') AS teacher_name
       FROM trial_classes t LEFT JOIN teachers tc ON tc.id = t.teacher_id
      ORDER BY t.class_date DESC, t.id DESC`
  );
  const all = rows.map((r) => ({ ...r, amount: Number(r.amount), credit_amount: Number(r.credit_amount), inscription_amount: Number(r.inscription_amount) }));
  const counts = { review: 0, pending: 0, paid: 0, attended: 0, cancelled: 0, all: all.length };
  for (const r of all) counts[r.status]++;
  const list = status ? all.filter((r) => r.status === status) : all;
  // Lo que viene primero, lo más próximo arriba
  if (['review', 'pending', 'paid'].includes(status)) list.sort((a, b) => a.class_date.localeCompare(b.class_date));
  return ok({ today, price: Number(settings.trial_price), counts, trials: list });
});
