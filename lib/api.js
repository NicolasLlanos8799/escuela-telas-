// ============================================
// lib/api.js — helpers de las rutas API.
//   handle(fn)      → captura errores de negocio y los devuelve como JSON
//   withClient(fn)  → exige sesión de familia (valida la cookie contra la base)
//   withTeacher(fn) → exige sesión de profe (valida la cookie contra la base)
//   withAdmin(fn)   → el middleware ya validó la cookie del panel
// ============================================
import { resolveClientFromRequest } from '@/lib/clientAuth';
import { resolveTeacherFromRequest } from '@/lib/teacherAuth';

export const ok = (data = {}, status = 200) => Response.json({ success: true, ...data }, { status });
export const fail = (error, status = 400, extra = {}) => Response.json({ success: false, error, ...extra }, { status });

export function handle(fn) {
  return async (request, ctx) => {
    try {
      return await fn(request, ctx);
    } catch (err) {
      if (err && typeof err.status === 'number' && err.status < 500) {
        return fail(err.message, err.status, err.fields ? { fields: err.fields } : {});
      }
      if (err?.name === 'UploadError') return fail(err.message, 400);
      console.error(`[api] ${request.method} ${new URL(request.url).pathname}:`, err);
      return fail('Error interno. Intentá de nuevo en unos minutos.', 500);
    }
  };
}

export function withClient(fn) {
  return handle(async (request, ctx) => {
    const client = await resolveClientFromRequest(request);
    if (!client) return fail('No autorizado', 401);
    return fn(request, ctx, client);
  });
}

export function withTeacher(fn) {
  return handle(async (request, ctx) => {
    const teacher = await resolveTeacherFromRequest(request);
    if (!teacher) return fail('No autorizado', 401);
    return fn(request, ctx, teacher);
  });
}

export const withAdmin = handle;

/** id numérico de un parámetro de ruta o 404. */
export async function idParam(ctx, name = 'id') {
  const params = await ctx.params;
  const n = Number(params[name]);
  if (!Number.isInteger(n) || n <= 0) throw Object.assign(new Error('No encontrado'), { status: 404 });
  return n;
}
