// GET → catálogo completo (con precios) para el formulario de inscripción.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadCatalog } from '@/lib/enroll';
import { listWaitlistForClient } from '@/lib/waitlist';
import { renewalActive } from '@/lib/renewals';
import { withClient, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withClient(async (request, ctx, client) => {
  const settings = await getSettings();
  const programs = await loadCatalog({ query }, settings.enrollment_year);
  const { rows: disciplines } = await query('SELECT id, title, description FROM disciplines ORDER BY sort_order, id');
  return ok({
    year: settings.enrollment_year,
    enrollmentOpen: settings.enrollment_open,
    feeDueDay: settings.fee_due_day,
    waitlistEnabled: settings.waitlist_enabled,
    waitlistHours: settings.waitlist_hold_hours,
    waitlist: await listWaitlistForClient(client.id),
    renewal: renewalActive(settings) ? { year: Number(settings.renewal_year) } : null,
    programs,
    disciplines,
  });
});
