// ============================================================
// middleware.js
// Primera barrera de las rutas privadas (corre en Edge, sin base de datos):
//
//   · /admin/* y /api/admin/*  → cookie HMAC `admin_session` firmada con SESSION_SECRET
//   · /account/* y /api/account/* → tiene que existir la cookie `client_session`
//   · /profe/* y /api/profe/*     → tiene que existir la cookie `teacher_session`
//
// La sesión de las familias se VALIDA contra la base en cada API
// (lib/clientAuth.js → requireClientId) y en el shell de la cuenta (que
// llama a /api/account/auth/me): acá sólo se evita servir las pantallas
// privadas a quien ni siquiera tiene cookie.
// ============================================================

import { NextResponse } from 'next/server';

async function computeAdminToken(secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('admin-session'));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const PUBLIC_ADMIN_PATHS = ['/admin/login', '/admin/login/olvide', '/admin/login/reset'];

const PUBLIC_ACCOUNT_PATHS = ['/account/login', '/account/registro', '/account/verificar-email', '/account/olvide', '/account/reset'];

const PUBLIC_ACCOUNT_API = [
  '/api/account/auth/login',
  '/api/account/auth/google',
  '/api/account/auth/register',
  '/api/account/auth/verify-email',
  '/api/account/auth/forgot-password',
  '/api/account/auth/reset-password',
];

const PUBLIC_TEACHER_PATHS = ['/profe/login', '/profe/clave', '/profe/olvide'];
const PUBLIC_TEACHER_API = ['/api/profe/auth/login', '/api/profe/auth/set-password', '/api/profe/auth/forgot-password', '/api/profe/auth/logout'];

const matches = (list, pathname) => list.some((p) => pathname === p || pathname.startsWith(p + '/'));

export async function middleware(request) {
  const { pathname } = request.nextUrl;

  const isAdminPage = pathname.startsWith('/admin') && !PUBLIC_ADMIN_PATHS.includes(pathname);
  const isAdminApi = pathname.startsWith('/api/admin');
  if (isAdminPage || isAdminApi) {
    const secret = process.env.SESSION_SECRET;
    const cookie = request.cookies.get('admin_session')?.value;
    if (!secret || cookie !== (await computeAdminToken(secret))) {
      if (isAdminApi) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
    return NextResponse.next();
  }

  const isAccountPage = pathname.startsWith('/account') && !matches(PUBLIC_ACCOUNT_PATHS, pathname);
  const isAccountApi = pathname.startsWith('/api/account') && !matches(PUBLIC_ACCOUNT_API, pathname);
  if (isAccountPage || isAccountApi) {
    if (!request.cookies.get('client_session')?.value) {
      if (isAccountApi) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
      const loginUrl = new URL('/account/login', request.url);
      loginUrl.searchParams.set('next', pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
  }

  const isTeacherPage = pathname.startsWith('/profe') && !matches(PUBLIC_TEACHER_PATHS, pathname);
  const isTeacherApi = pathname.startsWith('/api/profe') && !matches(PUBLIC_TEACHER_API, pathname);
  if (isTeacherPage || isTeacherApi) {
    if (!request.cookies.get('teacher_session')?.value) {
      if (isTeacherApi) return NextResponse.json({ success: false, error: 'No autorizado' }, { status: 401 });
      return NextResponse.redirect(new URL('/profe/login', request.url));
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*', '/account/:path*', '/api/account/:path*', '/profe/:path*', '/api/profe/:path*'],
};
