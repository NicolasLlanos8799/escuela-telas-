// DELETE → sale de la lista de espera (o rechaza la oferta). Si tenía un lugar reservado, pasa a la siguiente.
import { getSettings } from '@/lib/settings';
import { leaveWaitlist, processWaitlists } from '@/lib/waitlist';
import { withClient, ok, idParam } from '@/lib/api';

export const DELETE = withClient(async (request, ctx, client) => {
  await leaveWaitlist(await idParam(ctx), { clientId: client.id });
  await processWaitlists(await getSettings());
  return ok();
});
