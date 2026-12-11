// Inicio de sesión con Google (OAuth 2.0, flujo "authorization code").
// Variables: GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET. Sin ellas el botón no aparece.
// Redirect URI a registrar en Google: <NEXT_PUBLIC_BASE_URL>/api/account/auth/google/callback
import { baseUrl } from '@/lib/settings';

export const googleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const googleRedirectUri = () => `${baseUrl()}/api/account/auth/google/callback`;
export const STATE_COOKIE = 'g_state';

export function googleAuthUrl(state) {
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

/** Cambia el code por el perfil de Google. Lanza si algo falla. */
export async function fetchGoogleProfile(code) {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: googleRedirectUri(),
      grant_type: 'authorization_code',
    }),
  });
  const tok = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tok.access_token) throw new Error('Google rechazó el código');
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tok.access_token}` },
  });
  const info = await infoRes.json().catch(() => ({}));
  if (!infoRes.ok || !info.email) throw new Error('No pudimos leer el perfil de Google');
  return { email: String(info.email).toLowerCase(), emailVerified: info.email_verified === true, name: info.name || info.email };
}
