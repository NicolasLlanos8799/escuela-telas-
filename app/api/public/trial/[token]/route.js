// GET → la reserva (se accede con el enlace privado), con los datos para transferir.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { isUuid } from '@/lib/files';
import { handle, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = handle(async (request, ctx) => {
  const { token } = await ctx.params;
  if (!isUuid(token)) return fail('No encontramos esa reserva.', 404);
  const { rows: [t] } = await query(
    `SELECT id, label, class_date::text AS class_date, full_name, amount, kind, inscription_amount, status, note, (proof_file_id IS NOT NULL) AS has_proof
       FROM trial_classes WHERE token = $1`,
    [token]
  );
  if (!t) return fail('No encontramos esa reserva.', 404);
  const settings = await getSettings();
  return ok({
    trial: { ...t, amount: Number(t.amount), inscription_amount: Number(t.inscription_amount) },
    paymentInstructions: settings.payment_instructions || null,
    school: { name: settings.business_name, phone: settings.phone },
  });
});
