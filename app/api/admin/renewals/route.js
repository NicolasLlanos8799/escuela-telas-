// GET  → estado de la renovación (cuántas se renovaron y quiénes faltan).
// POST { action: 'open' | 'remind' | 'close' }
//   open   → abre la renovación del año siguiente y avisa a las familias
//   remind → vuelve a avisar sólo a quienes todavía no renovaron
//   close  → cierra la renovación y pasa la inscripción general al año nuevo
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { announceRenewal, renewalStats, renewalActive } from '@/lib/renewals';
import { withAdmin, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => ok({ renewal: await renewalStats(await getSettings()) }));

export const POST = withAdmin(async (request) => {
  const { action } = await request.json().catch(() => ({}));
  let settings = await getSettings();

  if (action === 'open') {
    if (renewalActive(settings)) return fail('La renovación ya está abierta.', 409);
    await query('UPDATE settings SET renewal_open = true, renewal_year = enrollment_year + 1, updated_at = now() WHERE id = 1');
    settings = await getSettings();
    const notified = await announceRenewal(settings);
    return ok({ renewal: await renewalStats(settings), notified });
  }
  if (action === 'remind') {
    if (!renewalActive(settings)) return fail('La renovación no está abierta.', 409);
    const notified = await announceRenewal(settings, { onlyPending: true });
    return ok({ renewal: await renewalStats(settings), notified });
  }
  if (action === 'close') {
    if (!renewalActive(settings)) return fail('La renovación no está abierta.', 409);
    await transact(async (tx) => {
      await tx.query('UPDATE settings SET enrollment_year = renewal_year, renewal_open = false, renewal_year = NULL, updated_at = now() WHERE id = 1');
      // La fila de espera era del año que termina: se reabre de cero para el año nuevo.
      await tx.query(`UPDATE waitlist SET status = 'cancelled', closed_at = now() WHERE status IN ('waiting', 'offered')`);
    });
    settings = await getSettings();
    return ok({ renewal: await renewalStats(settings), year: Number(settings.enrollment_year) });
  }
  return fail('Acción inválida.');
});
