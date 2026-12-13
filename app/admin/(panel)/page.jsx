'use client';
import { useEffect, useState } from 'react';
import { Empty, PageHead, Pager, SectionHead, Spinner, Stat, usePager } from '@/components/ui';
import PushPrompt from '@/components/PushPrompt';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { monthLabel, capitalize } from '@/lib/dates';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export default function Resumen() {
  const [d, setD] = useState(null);
  useEffect(() => { api('/api/admin/summary').then(setD); }, []);
  const teacherPager = usePager(d?.byTeacher || [], 10);
  if (!d) return <Spinner />;
  const { total, byTeacher, counts, occupancy } = d;

  const todo = [
    [counts.transfers_to_review, '/admin/cuotas?status=review', (n) => `${plural(n, 'comprobante', 'comprobantes')} de transferencia para revisar`],
    [counts.pending_enrollments, '/admin/alumnas?status=pending', (n) => `${plural(n, 'inscripción', 'inscripciones')} de competencia para aprobar`],
    [counts.docs_to_review, '/admin/alumnas?docs=pendiente', (n) => `${plural(n, 'alumna', 'alumnas')} con documentación para revisar`],
    [counts.waitlist_open, '/admin/espera', (n) => `${plural(n, 'persona', 'personas')} en lista de espera`],
    [counts.docs_missing, '/admin/alumnas?missing=1', (n) => `${plural(n, 'alumna', 'alumnas')} con documentación incompleta`],
    [total.overdue, `/admin/cuotas?status=overdue&period=${d.period}`, (n) => `${plural(n, 'cuota vencida', 'cuotas vencidas')} (con recargo)`],
  ].filter(([n]) => n > 0);

  const toCollect = total.pendingAmount + total.reviewAmount + total.overdueAmount;
  const pctPaid = total.count ? Math.round((total.paid / total.count) * 100) : 0;
  const groupsByProgram = occupancy.reduce((acc, g) => ((acc[g.program_name] ||= []).push(g), acc), {});

  return (
    <>
      <PageHead title="Resumen" sub={`${capitalize(monthLabel(d.period))} · cobro del 1 al ${d.dueDay}`} />
      <PushPrompt endpoint="/api/admin/push/subscribe" text="Recibí un aviso en el celular con cada inscripción, baja y pago." />

      <section aria-label="Indicadores">
        <div className="stats">
          <Stat href="/admin/alumnas?status=active" l="Alumnas activas" n={counts.active_students} sub={plural(counts.active_enrollments, 'inscripción', 'inscripciones')} />
          <Stat href={`/admin/cuotas?status=paid&period=${d.period}`} l="Cobrado este mes" n={formatMoney(total.paidAmount)} sub={`${total.paid} de ${total.count} cuotas (${pctPaid}%)`} kind="ok" />
          <Stat href={`/admin/cuotas?status=pending&period=${d.period}`} l="Falta cobrar" n={formatMoney(toCollect)} sub={toCollect === 0 ? 'Todo al día' : `${total.pending + total.overdue} pendientes${total.review ? ` · ${total.review} en revisión` : ''}`} kind={total.overdue ? 'bad' : 'warn'} />
          <Stat href={`/admin/cuotas?status=overdue&period=${d.period}`} l="Vencidas" n={total.overdue} sub={total.overdue ? formatMoney(total.overdueAmount) + ' con recargo' : 'Sin deudas'} kind={total.overdue ? 'bad' : ''} />
        </div>
      </section>

      <section className="card" style={{ marginTop: '1.2rem' }} aria-label="Para atender">
        <h2>Para atender {todo.length > 0 && <span className="badge warn" style={{ verticalAlign: 'middle' }}>{todo.length}</span>}</h2>
        <p className="card-desc">Lo que necesita una acción tuya, ordenado por urgencia.</p>
        {todo.length === 0 ? <Empty title="Todo al día">No hay nada pendiente por revisar.</Empty> : todo.map(([n, href, text]) => (
          <a key={href} href={href} className="todo"><span className="n">{n}</span><span>{text(n)}</span><span className="go">Ver</span></a>
        ))}
      </section>

      <section aria-label="Cuotas por profe">
        <SectionHead title="Cuotas por profe" sub="Cobrado y pendiente de este mes. Tocá una fila para ver sus cuotas."><a href={`/admin/cuotas?period=${d.period}`}>Ver todas las cuotas </a></SectionHead>
        <div className="table-wrap cards">
          <table className="t cards">
            <thead><tr><th>Profe</th><th className="num">Cuotas</th><th className="num">Pagadas</th><th className="num">En revisión</th><th className="num">Pendientes</th><th className="num">Vencidas</th><th className="num">Cobrado</th><th className="num">Falta cobrar</th></tr></thead>
            <tbody>
              {byTeacher.length === 0 && <tr><td colSpan={8}><Empty title="Todavía no hay cuotas este mes">Se generan solas el día 1, o desde Cuotas, botón Generar cuotas del mes.</Empty></td></tr>}
              {teacherPager.rows.map((t) => (
                <tr key={t.teacherId ?? 'none'} className="clickable" onClick={() => (window.location.href = `/admin/cuotas?teacher=${t.teacherId ?? 'none'}&period=${d.period}`)}>
                  <td data-l="Profe"><strong>{t.teacher}</strong></td>
                  <td className="num" data-l="Cuotas">{t.count}</td><td className="num" data-l="Pagadas">{t.paid}</td><td className="num" data-l="En revisión">{t.review}</td><td className="num" data-l="Pendientes">{t.pending}</td>
                  <td className="num" data-l="Vencidas" style={{ color: t.overdue ? 'var(--bad)' : undefined, fontWeight: t.overdue ? 700 : 400 }}>{t.overdue}</td>
                  <td className="num" data-l="Cobrado">{formatMoney(t.paidAmount)}</td>
                  <td className="num" data-l="Falta cobrar">{formatMoney(t.pendingAmount + t.reviewAmount + t.overdueAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager pager={teacherPager} />
      </section>

      <section aria-label="Ocupación">
        <SectionHead title="Ocupación de grupos" sub="Cuántas alumnas hay en cada grupo sobre su cupo máximo."><a href="/admin/grupos">Administrar clases </a></SectionHead>
        <div className="grid2">
          {Object.entries(groupsByProgram).map(([prog, groups]) => (
            <div className="card flat" key={prog}>
              <strong>{prog}</strong>
              {groups.map((g) => {
                const pct = Math.min(100, Math.round((g.taken / g.capacity) * 100));
                return (
                  <div key={g.id} style={{ marginTop: '.7rem' }}>
                    <div className="row between small"><span>{g.label || 'Grupo único'}{g.teacher_name ? <span className="muted"> · {g.teacher_name}</span> : null}</span><strong>{g.taken}/{g.capacity}</strong></div>
                    <div className={`bar ${pct >= 100 ? 'full' : pct >= 80 ? 'mid' : ''}`} style={{ marginTop: '.25rem' }}><i style={{ width: `${pct}%` }} /></div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
