// GET → clases y grupos con cupos disponibles (portada). No incluye precios.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadCatalog } from '@/lib/enroll';
import { handle, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const settings = await getSettings();
  const programs = await loadCatalog({ query }, settings.enrollment_year);
  return ok({
    school: { name: settings.business_name, subtitle: settings.business_subtitle, phone: settings.phone, address: settings.address },
    year: settings.enrollment_year,
    enrollmentOpen: settings.enrollment_open,
    programs: programs.map((p) => ({
      id: p.id, name: p.name, level_label: p.level_label, teacher_name: p.teacher_name, kind: p.kind,
      description: p.description, min_age: p.min_age, max_age: p.max_age,
      starts_on: p.starts_on, ends_on: p.ends_on, enrollment_open: p.enrollment_open, enrollment_opens_on: p.enrollment_opens_on,
      groups: p.groups.map((g) => ({
        id: g.id, label: g.label, days: g.days, start_time: g.start_time, end_time: g.end_time,
        schedule: g.schedule, capacity: g.capacity, left: g.left, full: g.full, component: g.component,
      })),
      plans: p.plans.map((pl) => ({ id: pl.id, name: pl.name, description: pl.description, items: pl.items })),
    })),
  });
});
