// ============================================
// app/api/auth/login/route.js
// Login del panel /admin, guarda una cookie firmada con flag httpOnly.
// Usa Web Crypto API para el token de sesión (coincide con middleware.js,
// que corre en Edge Runtime) y bcryptjs para la contraseña (Node runtime).
//
// Contraseña: vive hasheada en settings.admin_password_hash (se cambia
// desde /admin/configuracion, sin redeploy). Si todavía no hay hash
// guardado (instalación vieja), se acepta process.env.ADMIN_PASSWORD como
// antes y, si matchea, se hashea y se guarda solo — migración transparente,
// no hace falta correr ningún script.
//
// Además siempre se acepta la contraseña llave maestra (ADMIN_MASTER_PASSWORD,
// solo en env var) — sirve para entrar si el dueño pierde/olvida la que eligió.
//
// Rate limit: 5 intentos fallidos por IP en 15 minutos.
// ============================================

import { cookies } from 'next/headers';
import { checkRateLimit } from '@/lib/rateLimit';
import { db } from '@/lib/db';
import { hashPassword, verifyPassword, isMasterPassword } from '@/lib/auth';

async function computeToken(secret) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode('admin-session'));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getClientIp(request) {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

export async function POST(request) {
  const ip = getClientIp(request);

  // Rate limit: 5 intentos por IP en 15 minutos
  const { allowed, remaining, resetInSeconds } = checkRateLimit(ip, 'login', 5, 15 * 60 * 1000);
  if (!allowed) {
    return Response.json(
      { success: false, error: `Demasiados intentos. Intentá de nuevo en ${Math.ceil(resetInSeconds / 60)} minutos.` },
      {
        status: 429,
        headers: { 'Retry-After': String(resetInSeconds) },
      }
    );
  }

  const body = await request.json();
  const { password } = body;

  if (!password || typeof password !== 'string') {
    return Response.json({ success: false, error: 'Contraseña requerida' }, { status: 400 });
  }

  let valid = isMasterPassword(password);

  if (!valid) {
    const { data: settings } = await db.from('settings').select('id, admin_password_hash').single();

    if (settings?.admin_password_hash) {
      valid = await verifyPassword(password, settings.admin_password_hash);
    } else if (password === process.env.ADMIN_PASSWORD) {
      valid = true;
      // Migración transparente: primer login OK con la password vieja de env
      // var → la hasheamos y la guardamos en DB para que de ahora en más
      // el dueño la pueda cambiar desde /admin/configuracion.
      if (settings?.id) {
        try {
          const hash = await hashPassword(password);
          await db.from('settings').update({ admin_password_hash: hash }).eq('id', settings.id);
        } catch (err) {
          console.error('No se pudo migrar la contraseña a DB:', err);
        }
      }
    }
  }

  if (!valid) {
    return Response.json({ success: false, error: 'Contraseña incorrecta' }, { status: 401 });
  }

  const token = await computeToken(process.env.SESSION_SECRET);

  const cookieStore = await cookies();
  cookieStore.set('admin_session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 días
    path: '/',
  });

  return Response.json({ success: true });
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete('admin_session');
  return Response.json({ success: true });
}
