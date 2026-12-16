// GET → sólo el nombre de la escuela (lo usan los encabezados). Liviano y cacheable.
import { getSettings } from '@/lib/settings';
import { handle } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = handle(async () => {
  const s = await getSettings();
  return Response.json(
    { success: true, school: { name: s.business_name } },
    { headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300, stale-while-revalidate=3600' } }
  );
});
