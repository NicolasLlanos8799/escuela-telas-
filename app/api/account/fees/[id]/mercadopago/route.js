// POST → crea el link de pago de Mercado Pago por el importe de HOY (recargo incluido).
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { feeStatusOn } from '@/lib/fees';
import { createFeePreference, mercadoPagoAvailable, MercadoPagoError } from '@/lib/mercadopago';
import { withClient, ok, fail, idParam } from '@/lib/api';

export const POST = withClient(async (request, ctx, client) => {
  const id = await idParam(ctx);
  const settings = await getSettings();
  if (!mercadoPagoAvailable(settings)) return fail('El pago online no está habilitado. Podés pagar por transferencia.', 409);
  const today = todayIn(settings.timezone);

  const { rows } = await query(
    `SELECT f.*, s.first_name || ' ' || s.last_name AS student_name
       FROM fees f JOIN students s ON s.id = f.student_id WHERE f.id = $1 AND s.client_id = $2`,
    [id, client.id]
  );
  const fee = rows[0];
  if (!fee) return fail('Cuota no encontrada.', 404);
  const st = feeStatusOn(fee, settings, today);
  if (!st.payable) return fail('Esta cuota no está pendiente de pago.', 409);

  try {
    const pref = await createFeePreference({ fee, total: st.total, studentName: fee.student_name, payerEmail: client.email, settings, today });
    return ok({ url: pref.url, total: st.total });
  } catch (err) {
    if (err instanceof MercadoPagoError) {
      console.error('[mercadopago] preferencia:', err.message);
      return fail('No pudimos abrir Mercado Pago. Probá de nuevo o pagá por transferencia.', 502);
    }
    throw err;
  }
});
