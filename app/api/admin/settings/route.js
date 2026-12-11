// GET / PATCH → configuración de la escuela (nunca expone el hash de la contraseña)
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { mercadoPagoAvailable } from '@/lib/mercadopago';
import { isEmailConfigured } from '@/lib/mail';
import { ensureConfigured as pushConfigured } from '@/lib/push';
import { withAdmin, ok, fail } from '@/lib/api';

export const dynamic = 'force-dynamic';

const trimmed = (max) => (v) => String(v ?? '').trim().slice(0, max) || null;
const FIELDS = {
  business_name: (v) => { const s = String(v ?? '').trim().slice(0, 150); if (!s) throw new Error('El nombre no puede quedar vacío.'); return s; },
  business_subtitle: trimmed(150), phone: trimmed(50), address: trimmed(255), notify_owner_email: trimmed(150),
  notify_owner_email_enabled: (v) => v === true, enrollment_open: (v) => v === true, notify_fee_open: (v) => v === true,
  require_docs: (v) => v === true, mp_enabled: (v) => v === true,
  enrollment_year: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 2020 || n > 2100) throw new Error('Año inválido.'); return n; },
  fee_due_day: (v) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 28) throw new Error('El día de vencimiento tiene que estar entre 1 y 28.'); return n; },
  surcharge_type: (v) => { if (!['percent', 'fixed'].includes(v)) throw new Error('Tipo de recargo inválido.'); return v; },
  surcharge_value: (v) => { const n = Number(v); if (!(n >= 0) || n > 1e7) throw new Error('Recargo inválido.'); return Math.round(n * 100) / 100; },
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
    integrations: { email: isEmailConfigured(), push: pushConfigured(), mercadoPago: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN) && mercadoPagoAvailable(settings) },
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
  await query(`UPDATE settings SET ${sets.join(', ')}, updated_at = now() WHERE id = 1`, params);
  return ok({ settings: await getSettings() });
});
