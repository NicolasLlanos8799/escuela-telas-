// GET ?period=YYYY-MM → estado de las cuotas de las alumnas de la profe.
// Sólo lectura: sin comprobantes, medios de pago ni datos de contacto de las familias.
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf } from '@/lib/dates';
import { listFees, summarize } from '@/lib/adminQueries';
import { withTeacher, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withTeacher(async (request, ctx, teacher) => {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const requested = new URL(request.url).searchParams.get('period');
  if (requested && !/^\d{4}-(0[1-9]|1[0-2])$/.test(requested)) return fail('Período inválido.');
  const period = requested || periodOf(today);

  const fees = await listFees({ period, teacherId: teacher.id }, settings, today);
  return ok({
    period,
    summary: summarize(fees).total,
    fees: fees.map((f) => ({
      id: f.id, student_name: f.student_name, description: f.description, amount: f.amount, total: f.total,
      surcharge: f.surcharge, due_date: f.due_date, status: f.status, display_status: f.display_status, blocked: f.blocked, paid_at: f.paid_at,
    })),
  });
});
