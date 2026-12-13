// GET → CSV de las cuotas del período (mismos filtros que el listado). Se abre directo en Excel.
import { getSettings } from '@/lib/settings';
import { todayIn, periodOf, formatDateAR } from '@/lib/dates';
import { listFees } from '@/lib/adminQueries';
import { withAdmin } from '@/lib/api';

export const dynamic = 'force-dynamic';

const STATUS = { pending: 'Pendiente', overdue: 'Vencida', review: 'En revisión', paid: 'Pagada', waived: 'Bonificada' };
const cell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // evita fórmulas al abrir en Excel
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const GET = withAdmin(async (request) => {
  const sp = new URL(request.url).searchParams;
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  const period = sp.get('period') || periodOf(today);
  const fees = await listFees({ period, teacherId: sp.get('teacher'), programId: sp.get('program'), status: sp.get('status'), search: sp.get('search'), area: sp.get('area'), season: sp.get('season') }, settings, today);

  const header = ['Profe', 'Clase', 'Alumna', 'Responsable', 'Teléfono', 'Período', 'Vence', 'Cuota', 'Recargo', 'Total', 'Estado', 'Medio', 'Pagada el'];
  const lines = fees.map((f) => [
    f.teacher_name, f.description, f.student_name, f.client_name, f.client_phone || '', f.period, formatDateAR(f.due_date),
    f.amount, f.surcharge, f.total, STATUS[f.display_status] || f.display_status, f.paid_method || '', f.paid_at ? formatDateAR(new Date(f.paid_at).toISOString()) : '',
  ]);
  const csv = '﻿' + [header, ...lines].map((r) => r.map(cell).join(';')).join('\r\n');
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="cuotas-${period}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
