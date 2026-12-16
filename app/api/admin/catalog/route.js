// GET → todo el catálogo para el panel (incluye inactivos): profes, clases, grupos con ocupación, planes.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadCatalog, COMPONENT_LABELS } from '@/lib/enroll';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request) => {
  const settings = await getSettings();
  const { rows: teachers } = await query('SELECT id, name, email, active, commission_percent, inscription_percent, commission_tiers, created_at, (password_hash IS NOT NULL) AS has_access, last_login_at FROM teachers ORDER BY active DESC, name');
  // ?only=teachers → pantallas que sólo necesitan la lista de profes (filtros): se evita armar todo el catálogo.
  if (new URL(request.url).searchParams.get('only') === 'teachers') return ok({ teachers });
  const programs = await loadCatalog({ query }, settings.enrollment_year, { includeInactive: true });
  return ok({ year: settings.enrollment_year, renewalYear: settings.renewal_open ? settings.renewal_year : null, teachers, programs, components: COMPONENT_LABELS });
});
