// GET → catálogo completo (con precios) para el formulario de inscripción.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadCatalog } from '@/lib/enroll';
import { withClient, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withClient(async () => {
  const settings = await getSettings();
  const programs = await loadCatalog({ query }, settings.enrollment_year);
  return ok({
    year: settings.enrollment_year,
    enrollmentOpen: settings.enrollment_open,
    requireDocs: settings.require_docs,
    feeDueDay: settings.fee_due_day,
    programs,
  });
});
