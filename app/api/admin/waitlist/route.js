// GET → la fila de espera de todos los grupos (esperando y con lugar ofrecido).
import { listWaitlistAdmin } from '@/lib/waitlist';
import { getSettings } from '@/lib/settings';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async () => {
  const settings = await getSettings();
  return ok({ enabled: settings.waitlist_enabled, holdHours: settings.waitlist_hold_hours, entries: await listWaitlistAdmin() });
});
