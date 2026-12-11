'use client';
import { useEffect, useRef, useState } from 'react';
import { Alert, Badge, Modal, Spinner, StatusBadge, useToast } from '@/components/ui';
import { api, prepareFile } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { formatDateAR } from '@/lib/dates';

function DocRow({ student, kind, label, has, onDone, toast }) {
  const ref = useRef();
  const [busy, setBusy] = useState(false);
  async function upload(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set('file', await prepareFile(f));
      await api(`/api/account/students/${student.id}/files/${kind}`, { method: 'POST', form });
      toast('Archivo subido. Lo revisamos a la brevedad.');
      onDone();
    } catch (err) { toast(err.message, 'bad'); } finally { setBusy(false); e.target.value = ''; }
  }
  return (
    <div className="row between" style={{ padding: '.4rem 0' }}>
      <span>{has ? '✓' : '○'} {label}</span>
      <span className="row">
        {has && <a className="btn btn-ghost btn-sm" href={`/api/account/students/${student.id}/files/${kind}`} target="_blank" rel="noreferrer">Ver</a>}
        <button className="btn btn-ghost btn-sm" onClick={() => ref.current.click()} disabled={busy}>{busy ? 'Subiendo…' : has ? 'Reemplazar' : 'Subir'}</button>
        <input ref={ref} type="file" accept="image/*,application/pdf" hidden onChange={upload} />
      </span>
    </div>
  );
}

export default function Alumnas() {
  const [students, setStudents] = useState(null);
  const [baja, setBaja] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [toastEl, toast] = useToast();

  const load = () => api('/api/account/students').then((d) => setStudents(d.students));
  useEffect(() => { load(); }, []);
  if (!students) return <Spinner />;

  async function confirmBaja() {
    setBusy(true);
    try {
      await api(`/api/account/enrollments/${baja.enrollment.id}/baja`, { method: 'POST', json: { reason } });
      toast('Baja registrada.');
      setBaja(null); setReason('');
      load();
    } catch (err) { toast(err.message, 'bad'); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="page-head">
        <h1>Mis inscripciones</h1>
        <a className="btn btn-primary" href="/account/inscripcion">+ Inscribir</a>
      </div>
      {students.length === 0 && <div className="card"><p className="muted">Todavía no hay alumnas inscriptas.</p><a className="btn btn-primary" href="/account/inscripcion">Inscribir a una alumna</a></div>}

      {students.map((s) => (
        <div className="card" key={s.id}>
          <div className="row between">
            <h2 style={{ margin: 0 }}>{s.first_name} {s.last_name}</h2>
            <StatusBadge status={s.docs_status} />
          </div>
          <div className="muted small">DNI {s.dni} · nació el {formatDateAR(s.birth_date)}</div>
          {s.docs_status === 'observado' && s.docs_note && <Alert kind="bad">Documentación observada: {s.docs_note}</Alert>}

          <hr className="divider" />
          <h3>Documentación</h3>
          <DocRow student={s} kind="dni" label="DNI" has={s.has_dni} onDone={load} toast={toast} />
          <DocRow student={s} kind="certificado" label="Certificado médico" has={s.has_medical} onDone={load} toast={toast} />

          <hr className="divider" />
          <div className="row between"><h3 style={{ margin: 0 }}>Clases</h3><a className="btn btn-ghost btn-sm" href={`/account/inscripcion?alumna=${s.id}`}>+ Otra clase</a></div>
          {s.enrollments.length === 0 && <p className="muted small">Sin inscripciones.</p>}
          {s.enrollments.map((e) => (
            <div key={e.id} className="row between" style={{ padding: '.6rem 0', borderTop: '1px solid var(--line)' }}>
              <div style={{ flex: '1 1 260px' }}>
                <strong>{e.label}</strong>
                <div className="muted small">{e.year} · {formatMoney(e.monthly_fee)} por mes{e.teacher_name ? ` · Prof. ${e.teacher_name}` : ''}{e.baja_at ? ` · baja el ${formatDateAR(e.baja_at.slice(0, 10))}` : ''}</div>
              </div>
              <div className="row">
                <StatusBadge status={e.status} />
                {['active', 'pending'].includes(e.status) && <button className="btn btn-danger btn-sm" onClick={() => setBaja({ student: s, enrollment: e })}>Dar de baja</button>}
              </div>
            </div>
          ))}
        </div>
      ))}

      {baja && (
        <Modal title="Dar de baja" onClose={() => setBaja(null)}>
          <p><strong>{baja.student.first_name}</strong> dejaría de asistir a:</p>
          <p className="card flat">{baja.enrollment.label}</p>
          <Alert kind="warn">Se libera el lugar y no se generan más cuotas de los meses siguientes. La cuota del mes en curso, si todavía está pendiente, sigue disponible para pagar.</Alert>
          <div className="field" style={{ marginTop: '1rem' }}>
            <label>Motivo (opcional)</label>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Nos ayuda a mejorar" />
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost" onClick={() => setBaja(null)}>Cancelar</button>
            <button className="btn btn-danger" onClick={confirmBaja} disabled={busy}>{busy ? 'Procesando…' : 'Confirmar baja'}</button>
          </div>
        </Modal>
      )}
      {toastEl}
    </>
  );
}
