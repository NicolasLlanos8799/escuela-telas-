// POST { planId, shift, reason?, force? } → la dueña cambia a la alumna de plan de competencia.
// Rige desde el mes siguiente: la cuota de este mes queda como está (paga o pendiente) y
// el plan nuevo empieza a cobrarse el mes que viene. No se cobra otra inscripción.
import { transact } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { todayIn } from '@/lib/dates';
import { enrollStudent, cancelEnrollment, EnrollError } from '@/lib/enroll';
import { withAdmin, ok, idParam } from '@/lib/api';

export const POST = withAdmin(async (request, ctx) => {
  const id = await idParam(ctx);
  const body = await request.json().catch(() => ({}));
  const settings = await getSettings();
  const today = todayIn(settings.timezone);

  const result = await transact(async (tx) => {
    const { rows: [old] } = await tx.query('SELECT * FROM enrollments WHERE id = $1 FOR UPDATE', [id]);
    if (!old) throw new EnrollError('Inscripción no encontrada.', 404);
    if (old.kind !== 'plan' || old.status !== 'active') throw new EnrollError('Sólo se puede cambiar de plan una inscripción de competencia activa.', 409);
    const planId = Number(body.planId);
    if (!Number.isInteger(planId)) throw new EnrollError('Elegí el plan nuevo.');
    if (planId === old.plan_id) throw new EnrollError('Ya está en ese plan.');

    const { rows: [student] } = await tx.query(
      'SELECT s.*, c.id AS client_id FROM students s JOIN clients c ON c.id = s.client_id WHERE s.id = $1', [old.student_id]);

    // 1) cierra el plan anterior (libera sus lugares; no se borra nada)
    await cancelEnrollment(tx, id, { by: 'admin', reason: `Cambio de plan${body.reason ? `: ${String(body.reason).slice(0, 200)}` : ''}`, today });

    // 2) abre el plan nuevo (valida cupos y horarios; el grupo de color fija los horarios del plan)
    const [created] = await enrollStudent(tx, {
      student, settings, today,
      selections: [{ planId, shift: body.shift || old.shift || null }],
      options: { admin: true, autoApprove: true, force: !!body.force, year: old.year },
    });

    // 3) el mes en curso ya está cubierto por el plan anterior: se anula la cuota que
    //    se generó recién; el mes siguiente la crea el cobro mensual automático.
    await tx.query(
      `UPDATE fees SET status = 'cancelled', note = 'Cambio de plan: este mes sigue el plan anterior'
        WHERE enrollment_id = $1 AND status = 'pending'`,
      [created.id]
    );
    await tx.query(
      `UPDATE enrollments SET baja_reason = COALESCE(baja_reason, '') || $2 WHERE id = $1`,
      [id, ` (pasó a "${created.label}")`]
    );
    return { enrollment: created };
  });
  return ok(result);
});
