'use client';
import { useEffect, useState } from 'react';
import { Alert, Badge, Spinner, StatusBadge } from '@/components/ui';
import { api } from '@/lib/clientApi';
import AttendanceSheet from '@/components/AttendanceSheet';
import { formatMoney } from '@/lib/money';
import { formatDateAR, monthLabel, capitalize, addMonths, periodOf } from '@/lib/dates';

function Groups({ data }) {
  const [open, setOpen] = useState({});
  const [att, setAtt] = useState(null); // grupo con la lista abierta
  if (!data.groups.length) return <Alert kind="info">Todavía no tenés grupos asignados. Pedile a la escuela que te asigne tus clases.</Alert>;
  return data.groups.map((g) => (
    <div className="card" key={g.id}>
      <div className="row between">
        <div><h3 style={{ margin: 0 }}>{g.program_name}{g.label ? ` · ${g.label}` : ''}</h3>
          <div className="muted small">{g.schedule}{g.component ? ` · ${g.component}` : ''}</div></div>
        <div className="row"><Badge kind={g.taken >= g.capacity ? 'bad' : 'ok'}>{g.taken}/{g.capacity} alumnas</Badge>{g.waiting > 0 && <Badge kind="warn">{g.waiting} en espera</Badge>}</div>
      </div>
      <div style={{ marginTop: '.6rem' }}>
        <button className="btn btn-primary btn-sm" onClick={() => setAtt(att === g.id ? null : g.id)}>{att === g.id ? 'Cerrar lista' : 'Tomar lista'}</button>
        {att === g.id && <AttendanceSheet apiBase="/api/profe/attendance" groupId={g.id} />}
      </div>
      <div className="table-wrap" style={{ marginTop: '.7rem' }}>
        <table className="t">
          <thead><tr><th>Alumna</th><th>Edad</th><th>Contacto</th><th></th></tr></thead>
          <tbody>
            {g.students.length === 0 && <tr><td colSpan={4} className="muted">Sin alumnas inscriptas.</td></tr>}
            {g.students.map((s) => (
              <tr key={s.enrollment_id}>
                <td><strong>{s.name}</strong>{s.pending && <> <Badge kind="warn">Pendiente</Badge></>}{s.medical_notes && <div className="small" style={{ color: 'var(--bad)' }}>{open[s.enrollment_id] ? s.medical_notes : 'Ver nota médica'}</div>}</td>
                <td>{s.age}</td>
                <td className="small">
                  {s.age < 18 && s.guardian_name ? <>Resp.: {s.guardian_name} {s.guardian_phone}<br /></> : null}
                  Emergencia: {s.emergency_name} {s.emergency_phone}
                </td>
                <td className="num">{s.medical_notes && <button className="btn btn-ghost btn-sm" onClick={() => setOpen({ ...open, [s.enrollment_id]: !open[s.enrollment_id] })}>{open[s.enrollment_id] ? 'Ocultar' : 'Nota'}</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  ));
}

function Fees() {
  const [period, setPeriod] = useState(periodOf(new Date().toLocaleDateString('en-CA')));
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { setD(null); api(`/api/profe/fees?period=${period}`).then(setD).catch((e) => setError(e.message)); }, [period]);
  const sm = d?.summary;
  return (
    <>
      <div className="row between" style={{ marginBottom: '.8rem' }}>
        <button className="btn btn-ghost btn-sm" onClick={() => setPeriod(addMonths(period, -1))}>Anterior</button>
        <strong>{capitalize(monthLabel(period))}</strong>
        <button className="btn btn-ghost btn-sm" onClick={() => setPeriod(addMonths(period, 1))}>Siguiente</button>
      </div>
      <Alert kind="bad">{error}</Alert>
      {!d ? <Spinner /> : (
        <>
          <div className="card row" style={{ gap: '1.4rem' }}>
            <div><div className="muted small">Pagadas</div><strong>{sm.paid}</strong> <span className="muted small">{formatMoney(sm.paidAmount)}</span></div>
            <div><div className="muted small">En revisión</div><strong>{sm.review}</strong></div>
            <div><div className="muted small">Pendientes</div><strong>{sm.pending}</strong></div>
            <div><div className="muted small">Vencidas</div><strong style={{ color: sm.overdue ? 'var(--bad)' : undefined }}>{sm.overdue}</strong></div>
          </div>
          <div className="table-wrap" style={{ marginTop: '1rem' }}>
            <table className="t">
              <thead><tr><th>Alumna</th><th>Clase</th><th>Vence</th><th>Estado</th></tr></thead>
              <tbody>
                {d.fees.length === 0 && <tr><td colSpan={4} className="muted">No hay cuotas este mes.</td></tr>}
                {d.fees.map((f) => <tr key={f.id}><td>{f.student_name}</td><td className="small">{f.description}</td><td>{formatDateAR(f.due_date)}</td><td><StatusBadge status={f.display_status} />{f.blocked && <> <Badge kind="bad">No puede ingresar</Badge></>}</td></tr>)}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

export default function Panel() {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('grupos');
  const [error, setError] = useState('');
  useEffect(() => { api('/api/profe/groups').then(setData).catch((e) => { if (/autoriz/i.test(e.message)) window.location.href = '/profe/login'; else setError(e.message); }); }, []);
  async function logout() { await fetch('/api/profe/auth/logout', { method: 'POST' }); window.location.href = '/profe/login'; }
  if (!data) return error ? <Alert kind="bad">{error}</Alert> : <Spinner />;
  return (
    <>
      <div className="page-head"><h1>Hola, {data.teacher.name.split(' ')[0]}</h1><button className="btn btn-ghost btn-sm" onClick={logout}>Salir</button></div>
      <nav className="tabs" aria-label="Secciones" style={{ marginBottom: '1rem' }}>
        <button className={`tab${tab === 'grupos' ? ' active' : ''}`} onClick={() => setTab('grupos')}>Mis grupos</button>
        <button className={`tab${tab === 'cuotas' ? ' active' : ''}`} onClick={() => setTab('cuotas')}>Cuotas</button>
      </nav>
      {tab === 'grupos' ? <Groups data={data} /> : <Fees />}
    </>
  );
}
