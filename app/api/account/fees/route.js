// GET → mis cuotas (de todas mis alumnas), con el importe a pagar HOY y qué medios hay.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { feeStatusOn } from '@/lib/fees';
import { withClient, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withClient(async (request, ctx, client) => {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const { rows } = await query(
    `SELECT f.id, f.period, f.description, f.amount, f.due_date, f.status, f.surcharge, f.paid_amount, f.paid_at,
            f.paid_method, f.note, (f.proof_file_id IS NOT NULL) AS has_proof,
            s.id AS student_id, s.first_name || ' ' || s.last_name AS student_name
       FROM fees f JOIN students s ON s.id = f.student_id
      WHERE s.client_id = $1 AND f.status <> 'cancelled'
      ORDER BY f.period DESC, s.first_name, f.id`,
    [client.id]
  );
  const fees = rows.map((f) => {
    const st = feeStatusOn(f, settings, today);
    return { ...f, amount: Number(f.amount), due_date: String(f.due_date).slice(0, 10), ...st };
  });
  return ok({
    today,
    dueDay: settings.fee_due_day,
    surcharge: { type: settings.surcharge_type, value: settings.surcharge_value, value2: settings.surcharge2_value, tier1Until: settings.surcharge_tier1_until_day, blockAfter: settings.block_after_day },
    paymentInstructions: settings.payment_instructions || null,
    fees,
  });
});
