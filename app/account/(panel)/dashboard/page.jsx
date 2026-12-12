'use client';
import { useEffect, useState } from 'react';
import { Alert, Spinner } from '@/components/ui';
import PushPrompt from '@/components/PushPrompt';
import { useUser } from '@/components/AccountShell';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { formatDateAR } from '@/lib/dates';

export default function Dashboard() {
  const user = useUser();
  const [data, setData] = useState(null);

  useEffect(() => {
    Promise.all([api('/api/account/students'), api('/api/account/fees'), api('/api/account/waitlist'), api('/api/account/renewals')])
      .then(([s, f, w, r]) => setData({ students: s.students, fees: f, waitlist: w.entries, renewal: r }))
      .catch(() => setData({ students: [], fees: { fees: [] }, waitlist: [], renewal: null, error: true }));
  }, []);
  if (!data) return <Spinner />;

  const { students, fees, waitlist = [], renewal } = data;
  const offers = waitlist.filter((w) => w.status === 'offered');
  const waiting = waitlist.filter((w) => w.status === 'waiting');
  const toRenew = renewal?.open ? renewal.items.filter((i) => !i.renewed) : [];
  const payable = fees.fees.filter((f) => f.payable);
  const totalDue = payable.reduce((s, f) => s + f.total, 0);
  const late = payable.filter((f) => f.overdue);
  const lastDay = payable.filter((f) => f.lastDay);
  const missingDocs = students.filter((s) => (s.dni && !s.has_dni) || !s.has_medical);
  const first = user.name.split(' ')[0];

  return (
    <>
      <div className="page-head"><h1>Hola, {first} 👋</h1></div>
      <Alert kind="info">¿Querés probar otra actividad antes de inscribirte? <a href="/prueba">Reservá una clase de prueba</a>. Lo que pagues se descuenta de la inscripción.</Alert>
      <PushPrompt endpoint="/api/account/push/subscribe" text="Te avisamos cuando vence la cuota y cuando se confirma un pago." />

      {offers.map((w) => <Alert key={w.id} kind="ok"><strong>¡Se liberó un lugar!</strong> Te reservamos {w.label} ({w.schedule}) para {w.first_name} hasta el {new Date(w.offer_expires_at).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}. <a href="/account/inscripcion">Inscribir ahora</a></Alert>)}
      {toRenew.length > 0 && <Alert kind="info"><strong>Renovación {renewal.year} abierta:</strong> tenés {toRenew.length} inscripci{toRenew.length > 1 ? 'ones' : 'ón'} para renovar. <a href="/account/renovar">Renovar ahora</a></Alert>}
      {late.length > 0 && <Alert kind="bad"><strong>Tenés {late.length} cuota{late.length > 1 ? 's' : ''} vencida{late.length > 1 ? 's' : ''}.</strong> Ya se aplica el recargo; podés abonar igual desde <a href="/account/cuotas">Mis cuotas</a>.</Alert>}
      {lastDay.length > 0 && <Alert kind="warn"><strong>⏰ Hoy es el último día para pagar sin recargo.</strong> <a href="/account/cuotas">Pagar ahora</a></Alert>}
      {payable.length > 0 && (
        <div className={`pay-card${late.length ? ' late' : ''}`} style={{ marginBottom: '1rem' }}>
          <div className="lbl">{late.length ? 'Cuotas vencidas' : 'Para pagar'}</div>
          <div className="big">{formatMoney(totalDue)}</div>
          <div style={{ opacity: .9 }}>{payable.length} cuota{payable.length > 1 ? 's' : ''} · vence el {formatDateAR(payable[0].due_date)}</div>
          <a className="btn btn-primary" href="/account/cuotas">Ver y pagar</a>
        </div>
      )}
      {missingDocs.length > 0 && <Alert kind="warn">Falta documentación de {missingDocs.map((s) => s.first_name).join(', ')} (foto del DNI o certificado médico). Subila desde <a href="/account/alumnas">Mis inscripciones</a>.</Alert>}

      {waiting.length > 0 && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <h2>Lista de espera</h2>
          {waiting.map((w) => <div key={w.id} className="muted small">{w.first_name}: {w.label} ({w.schedule}) — puesto {w.position}</div>)}
        </div>
      )}

      <div className="card" style={{ marginTop: '1rem' }}>
        <h2>Mis inscripciones</h2>
        {students.length === 0 ? (
          <>
            <p className="muted">Todavía no hay inscripciones. ¿Quién va a cursar?</p>
            <div className="stack" style={{ display: 'grid', gap: '.6rem' }}>
              <a className="btn btn-primary btn-block" href="/account/inscripcion?para=me">Quiero inscribirme yo</a>
              <a className="btn btn-ghost btn-block" href="/account/inscripcion?para=other">Voy a inscribir a otra persona</a>
            </div>
          </>
        ) : (
          <>
            {students.map((s) => (
              <div key={s.id} style={{ padding: '.5rem 0', borderTop: '1px solid var(--line)' }}>
                <strong>{s.first_name} {s.last_name}</strong>
                {s.enrollments.filter((e) => ['active', 'pending'].includes(e.status)).map((e) => (
                  <div key={e.id} className="muted small">{e.label}{e.status === 'pending' ? ' — pendiente de aprobación' : ''}</div>
                ))}
              </div>
            ))}
            <div className="row" style={{ marginTop: '1rem' }}>
              <a className="btn btn-primary btn-sm" href="/account/inscripcion">Sumar una clase</a>
              <a className="btn btn-ghost btn-sm" href="/account/inscripcion?para=other">Inscribir a otra persona</a>
              <a className="btn btn-ghost btn-sm" href="/account/alumnas">Ver mis inscripciones</a>
            </div>
          </>
        )}
      </div>
    </>
  );
}
