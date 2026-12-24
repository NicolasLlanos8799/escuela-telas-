// GET → todo el catálogo para el panel (incluye inactivos): profes, clases, grupos con ocupación, planes.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadCatalog, COMPONENT_LABELS } from '@/lib/enroll';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const settings = await getSettings();
  const { rows: teachers } = await query('SELECT id, name, email, active, commission_percent, inscription_percent, commission_tiers, created_at, (password_hash IS NOT NULL) AS has_access, last_login_at FROM teachers ORDER BY active DESC, name');
  const programs = await loadCatalog({ query }, settings.enrollment_year, { includeInactive: true });
  // null = todavía no se aplicó el esquema: el panel oculta lo de disciplinas
  const disciplines = await query('SELECT * FROM disciplines ORDER BY sort_order, id').then((r) => r.rows).catch((e) => { if (e.code === '42P01') return null; throw e; });
  return ok({ disciplines, year: settings.enrollment_year, renewalYear: settings.renewal_open ? settings.renewal_year : null, teachers, programs, components: COMPONENT_LABELS });
});
