// GET → vuelta de Google. Valida el state, obtiene el email verificado por Google
// y abre la sesión (creando la cuenta si no existía). Como Google ya verificó el
// email, la cuenta queda verificada y no hace falta el mail de confirmación.
import crypto from 'crypto';
import { query } from '@/lib/db';
import { hashPassword, generateSessionToken, buildSessionCookie } from '@/lib/clientAuth';
import { fetchGoogleProfile, googleConfigured, STATE_COOKIE } from '@/lib/google';
import { baseUrl } from '@/lib/settings';

export const dynamic = 'force-dynamic';

const clearState = `${STATE_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
const back = (error) => new Response(null, {
  status: 302,
  headers: { Location: `${baseUrl()}/account/login?error=${error}`, 'Set-Cookie': clearState },
});

export async function GET(request) {
  if (!googleConfigured()) return back('google');
  const url = new URL(request.url);
  if (url.searchParams.get('error')) return back('google_cancel');

  const cookie = (request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${STATE_COOKIE}=([^;]+)`))?.[1] || '';
  const [state, rawNext = ''] = cookie.split('|');
  const given = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code');
  const sameState = state && given.length === state.length && crypto.timingSafeEqual(Buffer.from(state), Buffer.from(given));
  if (!sameState || !code) return back('google');

  try {
    const g = await fetchGoogleProfile(code);
    if (!g.emailVerified) return back('google_email');

    const { rows } = await query('SELECT id, active, email_verified FROM clients WHERE lower(email) = $1', [g.email]);
    let clientId;
    if (rows[0]) {
      if (!rows[0].active) return back('inactiva');
      clientId = rows[0].id;
      // Google confirma que el email es de quien entra. Si la cuenta estaba sin verificar
      // (alguien pudo registrarla con ese email), se descarta su contraseña anterior.
      if (!rows[0].email_verified) {
        const lock = await hashPassword(crypto.randomBytes(24).toString('hex'));
        await query(
          `UPDATE clients SET password_hash = $2, email_verified = true, verify_token = NULL, verify_expires = NULL, updated_at = now() WHERE id = $1`,
          [clientId, lock]
        );
      } else {
        await query(
          `UPDATE clients SET password_hash = COALESCE(password_hash, $2), updated_at = now() WHERE id = $1`,
          [clientId, await hashPassword(crypto.randomBytes(24).toString('hex'))]
        );
      }
    } else {
      // Contraseña aleatoria inutilizable: las sesiones exigen password_hash; si quiere una
      // propia puede usar "Olvidé mi contraseña".
      const lock = await hashPassword(crypto.randomBytes(24).toString('hex'));
      const ins = await query(
        `INSERT INTO clients (name, email, password_hash, email_verified) VALUES ($1, $2, $3, true) RETURNING id`,
        [String(g.name).slice(0, 150), g.email, lock]
      );
      clientId = ins.rows[0].id;
    }

    const { token, tokenHash, expiresAt } = generateSessionToken();
    await query(
      `INSERT INTO client_sessions (client_id, token_hash, expires_at, user_agent) VALUES ($1, $2, $3, $4)`,
      [clientId, tokenHash, expiresAt, request.headers.get('user-agent') || null]
    );
    await query('UPDATE clients SET last_login_at = now() WHERE id = $1', [clientId]);

    const next = decodeURIComponent(rawNext);
    const dest = /^\/account\/[A-Za-z0-9/_-]*(\?(grupo|plan)=\d+)?$/.test(next) ? next : '/account/dashboard';
    const headers = new Headers({ Location: `${baseUrl()}${dest}` });
    headers.append('Set-Cookie', buildSessionCookie(token, expiresAt));
    headers.append('Set-Cookie', clearState);
    return new Response(null, { status: 302, headers });
  } catch (err) {
    console.error('[google] login:', err.message);
    return back('google');
  }
}
