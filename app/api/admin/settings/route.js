// GET / PATCH → configuración de la escuela (nunca expone el hash de la contraseña)
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { isEmailConfigured } from '@/lib/mail';
import { ensureConfigured as pushConfigured } from '@/lib/push';
import { withAdmin, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

const trimmed = (max) => (v) => String(v ?? '').trim().slice(0, max) || null;
const FIELDS = {
  business_name: (v) => { const s = String(v ?? '').trim().slice(0, 150); if (!s) throw new Error('El nombre no puede quedar vacío.'); return s; },
  business_subtitle: trimmed(150), phone: trimmed(50), instagram: (v) => String(v ?? '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?].*$/, '').slice(0, 100) || null, tiktok: (v) => String(v ?? '').trim().replace(/^(https?:\/\/)?(www\.)?tiktok\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '').slice(0, 100) || null, address: trimmed(255), notify_owner_email: trimmed(150),
  notify_owner_email_enabled: (v) => v === true, enrollment_open: (v) => v === true, notify_fee_open: (v) => v === true,
  enrollment_year: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 2020 || n > 2100) throw new Error('Año inválido.'); return n; },
  fee_due_day: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 28) throw new Error('El día de vencimiento tiene que estar entre 1 y 28.'); return n; },
  surcharge_type: (v) => { if (!['percent', 'fixed'].includes(v)) throw new Error('Tipo de recargo inválido.'); return v; },
  surcharge_value: (v) => { const n = Number(v); if (!(n >= 0) || n > 1e7) throw new Error('Recargo inválido.'); return Math.round(n * 100) / 100; },
  surcharge2_value: (v) => { const n = Number(v); if (!(n >= 0) || n > 1e7) throw new Error('Recargo del segundo tramo inválido.'); return Math.round(n * 100) / 100; },
  surcharge_tier1_until_day: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 31) throw new Error('El último día del primer recargo tiene que estar entre 1 y 31.'); return n; },
  block_after_day: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 31) throw new Error('El día límite antes de no poder ingresar tiene que estar entre 1 y 31.'); return n; },
  about_text: trimmed(6000),
  trial_enabled: (v) => v === true,
  trial_price: (v) => { const n = Number(v); if (!(n >= 0) || n > 1e7) throw new Error('Precio de la clase de prueba inválido.'); return Math.round(n * 100) / 100; },
  new_enrollment_grace_days: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > 31) throw new Error('Días de gracia inválidos.'); return n; },
  payment_instructions: trimmed(1000),
  waitlist_enabled: (v) => v === true,
  waitlist_hold_hours: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 720) throw new Error('Las horas de reserva tienen que estar entre 1 y 720.'); return n; },
  billing_months: (v) => {
    const list = [...new Set((Array.isArray(v) ? v : []).map(Number))].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
    if (!list.length) throw new Error('Elegí al menos un mes de cobro.');
    return list;
  },
};

export const GET = withAdmin(async () => {
  const settings = await getSettings();
  return ok({
    settings,
    integrations: { email: isEmailConfigured(), push: pushConfigured() },
  });
});

export const PATCH = withAdmin(async (request) => {
  const body = await request.json();
  const sets = [];
  const params = [];
  try {
    for (const [key, fn] of Object.entries(FIELDS)) {
      if (body[key] === undefined) continue;
      params.push(fn(body[key]));
      sets.push(`${key} = $${params.length}`);
    }
  } catch (err) {
    return fail(err.message);
  }
  if (!sets.length) return fail('No hay cambios.');
  // Los tramos tienen que ir en orden: vencimiento < fin del primer recargo < límite
  if (body.fee_due_day !== undefined || body.surcharge_tier1_until_day !== undefined || body.block_after_day !== undefined) {
    const cur = await getSettings();
    const due = Number(body.fee_due_day ?? cur.fee_due_day);
    const t1 = Number(body.surcharge_tier1_until_day ?? cur.surcharge_tier1_until_day);
    const block = Number(body.block_after_day ?? cur.block_after_day);
    if (!(due < t1 && t1 <= block)) return fail(`Los días tienen que ir en orden: pago hasta el ${due}, primer recargo hasta un día posterior, y el límite para ingresar no puede ser anterior.`);
  }
  await query(`UPDATE settings SET ${sets.join(', ')}, updated_at = now() WHERE id = 1`, params);
  return ok({ settings: await getSettings() });
});
