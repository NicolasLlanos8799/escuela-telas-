// GET  → inscripciones que la familia puede renovar para el año siguiente.
// POST → { ids: [enrollmentId] } renueva las elegidas (cada una por separado).
import { getSettings } from '@/lib/settings';
import { listRenewable, renewEnrollments, renewalActive } from '@/lib/renewals';
import { withClient, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withClient(async (request, ctx, client) => {
  const settings = await getSettings();
  const items = await listRenewable(settings, client.id);
  return ok({
    open: renewalActive(settings),
    year: settings.renewal_year ? Number(settings.renewal_year) : null,
    items: items.map((i) => ({ id: i.id, student: `${i.first_name} ${i.last_name}`, label: i.label, monthly_fee: Number(i.monthly_fee), kind: i.kind, renewed: i.renewed })),
  });
});

export const POST = withClient(async (request, ctx, client) => {
  const { ids } = await request.json().catch(() => ({}));
  if (!Array.isArray(ids) || !ids.length) return fail('Elegí qué querés renovar.');
  const settings = await getSettings();
  const results = await renewEnrollments(settings, ids.map(Number).filter(Number.isInteger), { clientId: client.id });
  return ok({ results });
});
