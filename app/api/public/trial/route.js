// Clase de prueba — pública: sirve a quien tiene cuenta y a quien no.
// GET  → actividades y días disponibles, precio y si está habilitada.
// POST → reserva. Con sesión iniciada la reserva queda ligada a la cuenta.
//        Body: { groupId, date, fullName, email, phone, birthDate, guardianName?, notes?, website? }
import { query, transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { resolveClientFromRequest } from '@/lib/clientAuth';
import { loadTrialOptions, createTrial, owesInscriptionFor } from '@/lib/trial';
import { sendTrialBookedEmail } from '@/lib/emails';
import { notifyOwner } from '@/lib/notify';
import { formatMoney } from '@/lib/money';
import { checkRateLimit } from '@/lib/rateLimit';
import { handle, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

// GET ?kind=suelta&email=…  → con email, avisa si esa persona debería inscripción (primera vez o 2 meses sin clases)
export const GET = handle(async (request) => {
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const sp = new URL(request.url).searchParams;
  const kind = sp.get('kind') === 'suelta' ? 'suelta' : 'prueba';
  const enabled = kind === 'suelta' ? true : Boolean(settings.trial_enabled);
  const programs = enabled ? await loadTrialOptions({ query }, settings, today, kind) : [];
  let owesInscription = null;
  if (kind === 'suelta') {
    const client = await resolveClientFromRequest(request);
    const email = String(sp.get('email') || client?.email || '').trim().toLowerCase();
    if (client || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) owesInscription = await owesInscriptionFor({ query }, { clientId: client?.id, email }, settings, today);
  }
  return ok({ enabled, kind, price: Number(settings.trial_price), owesInscription, programs });
});

export const POST = handle(async (request) => {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || '127.0.0.1';
  if (!checkRateLimit(ip, 'trial', 6, 60 * 60 * 1000).allowed) return fail('Demasiados intentos. Probá más tarde.', 429);

  const body = await request.json();
  if (body.website) return ok({ token: null }); // campo trampa: los robots lo completan, las personas no

  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const client = await resolveClientFromRequest(request);

  const trial = await transact((tx) => createTrial(tx, {
    groupId: body.groupId, date: String(body.date || ''), input: body, settings, today, clientId: client?.id,
    kind: body.kind === 'suelta' ? 'suelta' : 'prueba',
  }));
  const what = trial.kind === 'suelta' ? 'clase suelta' : 'clase de prueba';

  await sendTrialBookedEmail(settings, { trial }).catch((e) => console.error('[trial] email:', e.message));
  await notifyOwner(settings, {
    subject: `Nueva ${what}: ${trial.full_name}`,
    title: `Nueva reserva de ${what}`,
    paragraphs: [`${trial.full_name} reservó una ${what}${client ? ' (con cuenta)' : ' (sin cuenta)'}. Falta que la abone.`],
    rows: [['Clase', trial.label], ['Día', trial.class_date instanceof Date ? trial.class_date.toISOString().slice(0, 10) : String(trial.class_date).slice(0, 10)], ['Contacto', `${trial.phone} · ${trial.email}`], ['Importe', formatMoney(trial.amount)]],
    path: '/admin/pruebas',
    push: { title: `Nueva ${what}`, body: `${trial.full_name} — ${trial.label}`, tag: 'prueba' },
  });
  return ok({ token: trial.token }, 201);
});
