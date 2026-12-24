// GET → redirige a Google. `?next=/account/...` vuelve a esa pantalla después de entrar.
import crypto from 'crypto';
import { googleConfigured, googleAuthUrl, STATE_COOKIE } from '@/lib/google';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const origin = new URL(request.url).origin;
  if (!googleConfigured()) return Response.redirect(`${origin}/account/login?error=google`, 302);
  const next = new URL(request.url).searchParams.get('next') || '';
  const safeNext = /^\/account\/[A-Za-z0-9/_-]*(\?(grupo|plan)=\d+)?$/.test(next) ? next : '';
  const state = crypto.randomBytes(24).toString('hex');
  const cookie = [
    `${STATE_COOKIE}=${state}|${encodeURIComponent(safeNext)}`,
    'HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=600',
    process.env.NODE_ENV === 'production' ? 'Secure' : '',
  ].filter(Boolean).join('; ');
  return new Response(null, { status: 302, headers: { Location: googleAuthUrl(state), 'Set-Cookie': cookie } });
}
