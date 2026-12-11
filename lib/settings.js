// ============================================
// lib/settings.js — configuración de la escuela (fila única, id = 1)
// ============================================
import { query } from '@/lib/db';
import { DEFAULT_TZ } from '@/lib/dates';

const FALLBACK = {
  id: 1,
  business_name: 'Escuela de Telas',
  timezone: DEFAULT_TZ,
  enrollment_year: new Date().getFullYear(),
  enrollment_open: true,
  fee_due_day: 10,
  surcharge_type: 'percent',
  surcharge_value: 10,
  new_enrollment_grace_days: 3,
  notify_fee_open: true,
  billing_months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  mp_enabled: true,
};

/** Devuelve la configuración (sin los campos de acceso del panel). Nunca lanza. */
export async function getSettings(db = { query }) {
  try {
    const { rows } = await db.query('SELECT * FROM settings WHERE id = 1');
    if (!rows[0]) return { ...FALLBACK };
    const { admin_password_hash, password_reset_token, password_reset_expires, ...safe } = rows[0];
    return { ...FALLBACK, ...safe, surcharge_value: Number(safe.surcharge_value) };
  } catch (err) {
    console.error('[settings] no se pudo leer la configuración:', err.message);
    return { ...FALLBACK };
  }
}

export function baseUrl() {
  return (process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
}
