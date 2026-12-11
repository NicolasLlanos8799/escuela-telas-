'use client';
import { useEffect, useState } from 'react';
import { Alert, Spinner } from '@/components/ui';
import PushPrompt from '@/components/PushPrompt';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { monthLabel, capitalize } from '@/lib/dates';

const Stat = ({ n, l, kind = '' }) => <div className={`stat ${kind}`}><div className="n">{n}</div><div className="l">{l}</div></div>;

export default function Resumen() {
  const [d, setD] = useState(null);
  useEffect(() => { api('/api/admin/summary').then(setD); }, []);
  if (!d) return <Spinner />;
  const { total, byTeacher, counts, occupancy } = d;
  const todo = [
    counts.transfers_to_review > 0 && ['/admin/cuotas?status=review', `${counts.transfers_to_review} transferencia${counts.transfers_to_review > 1 ? 's' : ''} para revisar`],
    counts.pending_enrollments > 0 && ['/admin/alumnas?status=pending', `${counts.pending_enrollments} inscripci${counts.pending_enrollments > 1 ? 'ones' : 'ón'} de competencia para aprobar`],
    counts.docs_to_review > 0 && ['/admin/alumnas?docs=pendiente', `${counts.docs_to_review} alumna${counts.docs_to_review > 1 ? 's' : ''} con documentación para revisar`],
    counts.docs_missing > 0 && ['/admin/alumnas?missing=1', `${counts.docs_missing} alumna${counts.docs_missing > 1 ? 's' : ''} con documentación incompleta`],
  ].filter(Boolean);

  return (
    <>
      <div className="page-head"><h1>Resumen</h1><span className="muted">{capitalize(monthLabel(d.period))}</span></div>
      <PushPrompt endpoint="/api/admin/push/subscribe" text="Recibí un aviso en el celular con cada inscripción, baja y pago." />

      <div className="stats">
        <Stat n={counts.active_students} l="Alumnas activas" />
        <Stat n={counts.active_enrollments} l="Inscripciones activas" />
        <Stat n={formatMoney(total.paidAmount)} l={`Cobrado (${total.paid} cuotas)`} kind="ok" />
        <Stat n={formatMoney(total.pendingAmount + total.reviewAmount + total.overdueAmount)} l="Por cobrar" kind={total.overdue ? 'bad' : 'warn'} />
      </div>

      {todo.length > 0 && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <h2>Para atender</h2>
          {todo.map(([href, text]) => <div key={href} style={{ padding: '.35rem 0' }}>• <a href={href}>{text}</a></div>)}
        </div>
      )}

      <h2 style={{ marginTop: '1.6rem' }}>Cuotas por profe — {monthLabel(d.period)}</h2>
      <div className="table-wrap">
        <table className="t">
          <thead><tr><th>Profe</th><th className="num">Cuotas</th><th className="num">Pagadas</th><th className="num">En revisión</th><th className="num">Pendientes</th><th className="num">Vencidas</th><th className="num">Cobrado</th><th className="num">Falta cobrar</th></tr></thead>
          <tbody>
            {byTeacher.length === 0 && <tr><td colSpan={8} className="muted">Todavía no hay cuotas este mes.</td></tr>}
            {byTeacher.map((t) => (
              <tr key={t.teacherId ?? 'none'} className="clickable" onClick={() => (window.location.href = `/admin/cuotas?teacher=${t.teacherId ?? 'none'}&period=${d.period}`)}>
                <td><strong>{t.teacher}</strong></td>
                <td className="num">{t.count}</td><td className="num">{t.paid}</td><td className="num">{t.review}</td><td className="num">{t.pending}</td>
                <td className="num" style={{ color: t.overdue ? 'var(--bad)' : undefined, fontWeight: t.overdue ? 700 : 400 }}>{t.overdue}</td>
                <td className="num">{formatMoney(t.paidAmount)}</td>
                <td className="num">{formatMoney(t.pendingAmount + t.reviewAmount + t.overdueAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Cobro del 1 al {d.dueDay}. Pasado el {d.dueDay} las cuotas impagas figuran como vencidas y llevan recargo.</p>

      <h2 style={{ marginTop: '1.6rem' }}>Ocupación de grupos</h2>
      <div className="grid2">
        {occupancy.map((g) => {
          const pct = Math.min(100, Math.round((g.taken / g.capacity) * 100));
          return (
            <div className="card flat" key={g.id}>
              <div className="row between"><strong>{g.program_name}{g.label ? ` · ${g.label}` : ''}</strong><span className="small">{g.taken}/{g.capacity}</span></div>
              <div className="muted small">{g.teacher_name}</div>
              <div className={`bar ${pct >= 100 ? 'full' : pct >= 80 ? 'mid' : ''}`} style={{ marginTop: '.4rem' }}><i style={{ width: `${pct}%` }} /></div>
            </div>
          );
        })}
      </div>
    </>
  );
}
