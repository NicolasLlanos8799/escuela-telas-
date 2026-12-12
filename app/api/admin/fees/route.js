// GET  → cuotas filtradas + totales por profe. ?period=YYYY-MM&teacher=&program=&status=&search=
// POST → genera las cuotas del mes actual que falten (el cron lo hace solo cada día)
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf } from '@/lib/dates';
import { listFees, summarize } from '@/lib/adminQueries';
import { ensureMonthlyFees } from '@/lib/feeOps';
import { transact } from '@/lib/db';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request) => {
  const sp = new URL(request.url).searchParams;
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const period = sp.get('period') || periodOf(today);
  const filters = { period, teacherId: sp.get('teacher'), programId: sp.get('program'), search: sp.get('search'), area: sp.get('area'), season: sp.get('season') };

  // Los totales se calculan sin el filtro de estado, para que los chips de arriba no cambien al filtrar.
  const all = await listFees(filters, settings, today);
  const status = sp.get('status');
  const fees = status
    ? all.filter((f) => (status === 'overdue' ? f.display_status === 'overdue' : status === 'pending' ? f.status === 'pending' : f.status === status))
    : all;
  return ok({ period, today, fees: fees.map(({ client_email, client_phone, ...f }) => ({ ...f, client_email, client_phone })), ...summarize(all) });
});

export const POST = withAdmin(async () => {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const created = await transact((tx) => ensureMonthlyFees(tx, settings, today));
  return ok({ created });
});
